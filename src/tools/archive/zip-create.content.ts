/**
 * Editorial content for the zip-create tool page.
 *
 * Kept out of ``zip-create.meta.ts`` so the eager client registry never ships this
 * prose: pages and SEO endpoints import it at build time only.
 */
export const content = {
  article: [
    {
      heading: 'One archive from a pile of files',
      body: 'Drop one or more files and this tool bundles them into a single archive. The format selector picks ZIP, TAR or TAR.GZ: ZIP uses fflate, TAR writes a POSIX ustar stream, and TAR.GZ wraps that stream in gzip. Every file is read fully into memory, and the result comes back as a downloadable blob plus stats for file count, input bytes, output bytes and ratio.',
    },
    {
      heading: 'Encrypting a ZIP with AES-256',
      body: 'Type a password and the ZIP is written by zip.js with AES-256 encryption (WinZip AE-2). The password never leaves the page. Any unzip tool that understands AES ZIPs — 7-Zip, WinZip, current Info-ZIP unzip builds — asks for it when opening the archive; macOS Archive Utility only reads legacy ZipCrypto, so use 7-Zip or Keka there. Leave the field blank for an ordinary unencrypted ZIP, which is what most recipients expect.',
    },
    {
      heading: 'ZIP, TAR or TAR.GZ?',
      body: 'ZIP is the portable choice and the only format here that can be encrypted. TAR keeps a plain POSIX archive for Linux and build tooling, with no compression of its own. TAR.GZ compresses that TAR with gzip, which pays off for text and logs and barely helps with files that are already compressed, such as JPEGs.',
    },
    {
      heading: 'The options that change the result',
      body: 'For ZIP, the compression level runs from 0, storing entries uncompressed and fastest, to 9 for the smallest output at the cost of time; 6 is the default middle ground. Flatten stores each file under its basename alone, dropping folders and letting same-named files collide. The archive name sets the download filename, and the matching extension is applied for the chosen format. Entry names must be clean relative paths: absolute paths, drive-letter prefixes such as C:, and names with empty, dot or traversal segments like .. are rejected, since an entry must never escape the archive root on extraction. With flatten off, the browser-supplied folder path is preserved.',
    },
    {
      heading: 'Nothing is sent anywhere',
      body: 'Compression and encryption run on your device inside this tab. No file bytes or passwords are uploaded and nothing leaves your browser, so sensitive documents can be archived freely and the tool keeps working offline.',
    },
  ],
  faq: [
    {
      q: 'Which programs can open an encrypted ZIP?',
      a: 'The archive uses AES-256 in WinZip AE-2 format, so 7-Zip, WinZip and current Info-ZIP unzip builds open it once you type the password. Tools that only know the legacy ZipCrypto scheme, including the built-in macOS Archive Utility, may refuse it; use 7-Zip or Keka on macOS instead.',
    },
    {
      q: 'Can I password-protect a TAR archive?',
      a: 'No. TAR and TAR.GZ have no built-in encryption, so the password option applies to ZIP only and the tool refuses to create an unencrypted TAR when a password is set. Wrap the files in a ZIP when a password is required.',
    },
    {
      q: 'Why did my upload fail with an "Invalid archive path" error?',
      a: 'Entry names must be relative and free of empty, dot or traversal segments. Absolute paths, drive-letter prefixes like C:, or names containing .. are rejected so the archive can never contain entries that would escape its root on extraction.',
    },
    {
      q: 'Does flattening lose the folder structure?',
      a: 'When the flatten option is on, each file is stored under only its basename, so all folders are dropped and files sharing a name collide in the archive. Leave flatten off to preserve the original webkitRelativePath folder layout.',
    },
    {
      q: 'Is the archive compatible with other tools?',
      a: 'Yes. Unencrypted ZIPs are standard PKZIP/deflate archives, TAR output is POSIX ustar, and TAR.GZ is an ordinary gzip-compressed TAR, so the usual readers on Windows, macOS and Linux open them. Encryption is the one exception noted above.',
    },
  ],
} as const;
