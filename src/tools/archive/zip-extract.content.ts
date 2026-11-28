/**
 * Editorial content for the zip-extract tool page.
 *
 * Kept out of ``zip-extract.meta.ts`` so the eager client registry never ships this
 * prose: pages and SEO endpoints import it at build time only.
 */
export const content = {
  article: [
    {
      heading: 'What it does',
      body: 'You pick one archive and every entry inside becomes its own downloadable file. The tool reports each path with its size and whether it was extracted or skipped, so you can see exactly what came out of the archive.',
    },
    {
      heading: 'Formats and how they are read',
      body: 'ZIP is decompressed with fflate after the central directory is checked. An encrypted ZIP is decrypted with zip.js using the password you supply; both AES and legacy ZipCrypto entries are handled. TAR, TAR.GZ and TGZ use the built-in TAR reader, and a bare GZ file is inflated to the single file inside it. RAR (v4 and v5), 7z, TAR.BZ2 and TAR.XZ are decoded by libarchive compiled to WebAssembly, which runs in a worker on your device.',
    },
    {
      heading: 'Opening a password-protected ZIP',
      body: 'Type the password in the password field. It is used only in this tab and is never stored or sent anywhere. Without a password, or with the wrong one, the tool stops with a clear error instead of writing unreadable files. RAR and 7z passwords are not supported: those archives are refused even when a password is supplied.',
    },
    {
      heading: 'The path filter',
      body: 'The filter is a plain substring match: only paths containing the text you type are extracted, and the rest are marked skipped. Leave it blank for the whole archive, or type a folder or extension to pull out just the part of a large archive you actually want.',
    },
    {
      heading: 'Limits, caveats and privacy',
      body: 'Extraction stops after the first 200 matching entries per file. Paths that are absolute, use drive letters or contain . or .. are never written out, and separators in entry names become underscores, so folders arrive as a flat list of files. Bare .bz2 and .xz files and multi-volume sets are not supported. The archive is read on your device with nothing uploaded.',
    },
  ],
  faq: [
    {
      q: 'Which archive formats can it open?',
      a: 'ZIP, RAR (v4 and v5), 7z, TAR, TAR.GZ, TGZ, TAR.BZ2, TBZ2, TAR.XZ, TXZ and GZ. A bare .bz2 or .xz file holds no file names, so it cannot be extracted here; wrap it in a TAR first. Multi-volume archives (such as part1.rar plus part2.rar) are not supported either.',
    },
    {
      q: 'Can I open a password-protected ZIP?',
      a: 'Yes. Encrypted ZIPs are detected from the central directory and decrypted with zip.js using the password you type; both AES and legacy ZipCrypto are supported. If the password is missing or wrong you get an error rather than unreadable files. RAR and 7z archives with passwords are not supported.',
    },
    {
      q: 'Is my password stored or uploaded?',
      a: 'No. The password is used in memory to decrypt the archive in this tab and is never written to storage or sent over the network. The archive bytes stay on your device too.',
    },
    {
      q: 'Why is an entry marked skipped (limit)?',
      a: 'Extraction stops after the first 200 matching, safe entries so a very large archive does not flood your browser with downloads. Reduce the set by using the path filter, or extract the archive in a tool that writes to disk instead.',
    },
    {
      q: 'Why is a file marked skipped but looks fine?',
      a: 'A path is only extracted when it is relative and has no . or .. segments and no drive-letter prefix. Entries with unsafe names, or that do not match the filter, are reported as skipped rather than extracted.',
    },
  ],
} as const;
