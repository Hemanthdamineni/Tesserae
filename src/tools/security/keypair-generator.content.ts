export const content = {
  article: [
    {
      heading: 'Keys made by the browser itself',
      body: 'The pair comes from WebCrypto (crypto.subtle.generateKey), the same API a page uses to sign or encrypt. The private key material is generated inside the browser, marked extractable only so it can be exported for you, and never touches a server. Reload the page and the key is gone: there is nowhere it was stored.',
    },
    {
      heading: 'Which algorithm to pick',
      body: 'ECDSA P-256 is the default: short keys, fast signing, and accepted by TLS, JWT and most platforms. P-384 is the same scheme over a wider curve. RSA-PSS 2048 and RSA-OAEP 2048 keep compatibility with older systems that expect RSA; one signs, the other encrypts, and their keys are not interchangeable. Ed25519 is the smallest and fastest option, but only recent engines implement it, so when one does not, the tool says so instead of pretending.',
    },
    {
      heading: 'PEM or JWK?',
      body: 'PEM is what OpenSSL, nginx and most command-line tools read: the public half as SubjectPublicKeyInfo and the private half as PKCS#8. JWK is JSON, which is what a JWT signer or a JWKS endpoint wants. Both are produced from the same key, so choosing JWK does not lose the private half — it is simply serialised differently, with the private fields present only in the private object.',
    },
    {
      heading: 'Handling the private half',
      body: 'Copy the private key into your secret store now. Anyone holding it can sign as you or decrypt what is encrypted to you, and no password on this page protects it after you close the tab. This tool generates keys; it does not store, rotate or revoke them.',
    },
  ],
  faq: [
    {
      q: 'Are my keys sent anywhere?',
      a: 'No. Generation and export happen in this page with WebCrypto, and the tool works offline.',
    },
    {
      q: 'Can the browser promise me randomness is safe?',
      a: 'WebCrypto draws from the platform cryptographic random source. That is the strongest source a browser exposes to a page; a dedicated offline generator is still the right choice for high-value long-lived keys.',
    },
    {
      q: 'Why does Ed25519 sometimes fail?',
      a: 'Older engines do not implement Ed25519 in WebCrypto. The tool checks by attempting generation and reports the failure instead of producing a different key type.',
    },
    {
      q: 'Is the private key extractable?',
      a: 'It is exported as PEM or JWK for you to copy, so the page marks it extractable for that export; it is not written to storage or kept after a reload.',
    },
  ],
};
