"""Build and verify the admission-only additions to the current Shanghai file archive."""
import argparse
import hashlib
import io
import json
from pathlib import Path
from zipfile import BadZipFile, ZipFile, ZipInfo

ORIGINAL = '55c0ba46ed9c4003f609727b309e690f4474c488a416025382820accd7a852d4'
MANIFEST = 'b4b623b28f17c5e9181aed932c573be6775a6b49121f165e078e01059356d21f'
SOURCE = Path(__file__).resolve().parents[1] / 'cloudfunctions' / 'user-storage-api'
COMPAT = Path(__file__).resolve().parent / 'file-source-compat'
WRAPPER = ('source-entry.js', 'source-fence.js', 'download-locator.js')
PROJECTIONS = ('membership-authority.js', 'delegate-status.js', 'internal.js', 'account-access.js', 'lib/membership.js')


def replace_once(source, before, after):
    if source.count(before) != 1:
        raise ValueError('Legacy download integration point changed')
    return source.replace(before, after)


def download_modules(z):
    # Only download requests load these additional modules. All legacy archive
    # entries are retained verbatim, including the active SDK router and signer.
    index = replace_once(z.read('index.js'), b"require('./router')", b"require('./download-router')")
    router = replace_once(z.read('router.js'), b"require('./storage')", b"require('./download-storage')")
    begin = b"      const getStorage = delegatedDriveAsset ? getAssetStorage : getPrivateStorage\n      return await downloadStorageFile("
    router = replace_once(router, begin, b"      return await downloadStorageFile(")
    options = b'''          downloadFile: storageKey => getStorage().getObject(storageKey),
          createDownloadUrl: (storageKey, disposition) => disposition
            ? getStorage().createDownloadUrl(storageKey, disposition)
            : getStorage().createDownloadUrl(storageKey),'''
    router = replace_once(router, options, b'''          resolveDownloadStorage: (file, ownerPrefix, scopePrefix) => require('./download-locator').downloadAccess(file, {
            userId, ownerPrefix, scopePrefix, delegatedDriveAsset, delegatedWebResume, getPrivateStorage, getAssetStorage,
          }),''')
    storage = replace_once(z.read('storage.js'), b"  let downloadUrl = ''", b"""  const ownerPrefix = 'user-storage/' + sanitizePathSegment(userId, 'user') + '/'
  const scopePrefix = makeStorageKey({ userId, appId: file.appId, reservationId: file.reservationId, fileName: 'x' }).slice(0, -1)
  options = options.resolveDownloadStorage(file, ownerPrefix, scopePrefix)
  let downloadUrl = ''""")
    return {'download-index.js': index, 'download-router.js': router, 'download-storage.js': storage}


def additions(z, projections=SOURCE):
    files = {name: (COMPAT / name).read_bytes() for name in WRAPPER}
    files.update({'quota-read/' + name: (projections / name).read_bytes() for name in PROJECTIONS})
    files.update(download_modules(z))
    return files


def manifest(z, names):
    result = hashlib.sha256()
    for name in sorted(names):
        info = z.getinfo(name)
        digest = hashlib.sha256(z.read(info)).hexdigest()
        parts = [name, info.external_attr, info.file_size, digest]
        result.update(json.dumps(parts, separators=(',', ':')).encode() + b'\n')
    return result.hexdigest()


def verify_compat(data, projections=SOURCE):
    with ZipFile(io.BytesIO(data)) as z:
        files = additions(z, projections)
        names = z.namelist()
        if len(names) != len(set(names)):
            raise ValueError('Duplicate package filenames')
        if manifest(z, set(names) - set(files)) != MANIFEST:
            raise ValueError('The original files or dependencies changed')
        for name, content in files.items():
            if z.read(name) != content:
                raise ValueError('Deployed compatibility entry differs from checkout')


def build(source, projections=SOURCE):
    if hashlib.sha256(source).hexdigest() != ORIGINAL:
        raise ValueError('Unexpected pre-migration archive')
    packet = io.BytesIO(source)
    with ZipFile(packet, 'a') as z:
        files = additions(z, projections)
        if set(z.namelist()) & set(files):
            raise ValueError('Compatibility entry already present')
        for name, content in files.items():
            info = ZipInfo(name)
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            z.writestr(info, content)
    data = packet.getvalue()
    verify_compat(data, projections)
    return data


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('original', type=Path)
    p.add_argument('output', type=Path)
    p.add_argument('--projections', type=Path, default=SOURCE, help='Reviewed user-storage-api module directory')
    args = p.parse_args()
    try:
        data = build(args.original.read_bytes(), args.projections)
        with args.output.open('xb') as output:
            output.write(data)
        print(hashlib.sha256(data).hexdigest())
    except (OSError, ValueError, BadZipFile, KeyError) as e:
        p.exit(1, 'File compatibility build failed (' + type(e).__name__ + ').\n')
