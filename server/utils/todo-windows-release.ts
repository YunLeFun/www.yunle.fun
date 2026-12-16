import { Buffer } from 'node:buffer'
import { constants, createPublicKey, verify } from 'node:crypto'
import { todoWindowsFallbackVersion } from '../../shared/utils/todo-windows'

// Pinned SPKI from YunLeFun/todo, apps/windows/YunTodo.update-key.
const publicKey = createPublicKey({
  key: Buffer.from('MIIBojANBgkqhkiG9w0BAQEFAAOCAY8AMIIBigKCAYEA3XfA8Lb5zMhMhz7+ui9jRgrJaRnqTH2N+hSzw4dUOODI5fPe3wHZuunk37XGQlv7PPSvypWmdGkkCQL3MbqOGTLuAX8j97iJ5Y40zNQHucu088J3jDPIKA/el4lRx4y7gvDJ/8iIRvYEP8HwyKnMa05/5OjzVjaemKBFyPdmjC+YbDAHmphKyoAH7Dv1dCd/B3XbI5DWDO8iYE7AvPWCSHmSIC9JGoHGBEV7cWNvSx9MVT+RzZ1e+8ZtzJB7DFuNjqFfIy6bA26GdajdfTKv2HEmlCo4QOIDpAfLxyr1Dp//Nlb+cCPAC4b0jxR281atA/pdaLhVncHe9+Byy4e9q1Gaxr56le9VMiWeVPFay+qpbF4X2M0KttCa28eOvejv8lx86fjtAOZNucpaKigQXr9smAqfWQuhGKV1sEwqrYBYOcvoJKIo9K5mJIT/4EDiWWuJumRpTMNbSMQ1B6kkzi6SyVbob+FajCLcDCViUv/AxcwRuk3c4Xi8H4/JCjKBAgMBAAE=', 'base64'),
  format: 'der',
  type: 'spki',
})

export function verifiedTodoWindowsVersion(value: unknown, minimumVersion = todoWindowsFallbackVersion): string | null {
  if (!Array.isArray(value) || value.length !== 1)
    return null
  const release = value[0]
  if (release?.draft !== false || release.prerelease !== false || !Array.isArray(release.assets))
    return null
  const tag = release.tag_name
  if (typeof tag !== 'string' || !/^windows-v\d{1,5}\.\d{1,5}\.\d{1,5}(?:\.\d{1,5})?$/.test(tag))
    return null
  const version = tag.slice('windows-v'.length)
  const parts = version.split('.').map(Number)
  const floor = minimumVersion.split('.').map(Number)
  const different = parts.findIndex((part, i) => part !== (floor[i] ?? 0))
  if (parts.some(part => part > 65535) || (different !== -1 && parts[different]! < (floor[different] ?? 0)))
    return null

  for (const arch of ['x64', 'arm64']) {
    const name = `yuntodo-windows-${arch}.zip`
    const assets = release.assets.filter((asset: { name?: unknown } | null) => asset?.name === name)
    if (assets.length !== 1)
      return null
    const { digest, signature } = assets[0]
    if (typeof digest !== 'string' || !/^sha256:[a-f0-9]{64}$/.test(digest)
      || typeof signature !== 'string' || !/^[\w+/]{512}$/.test(signature)) {
      return null
    }
    const message = Buffer.from(`${tag}\n${name}\n${digest}`)
    if (!verify('sha256', message, {
      key: publicKey,
      padding: constants.RSA_PKCS1_PSS_PADDING,
      saltLength: constants.RSA_PSS_SALTLEN_DIGEST,
    }, Buffer.from(signature, 'base64'))) {
      return null
    }
  }
  return version
}
