# keypair-generator
## Job
Generate an asymmetric key pair in the browser and export it as PEM (SPKI public, PKCS#8 private) or JWK.
## Demand
SSH and JWT setups start with "I need a key pair"; the usual answers are web services that keep a copy of the private key, or a toolchain the user may not have installed.
## Overlap
hash and checksum-validator compute digests, totp-authenticator derives codes, file-encrypt encrypts with a password. None generates or exports an asymmetric key pair.
## Test
src/tools/security/keypair-generator.test.ts — PEM/JWK export shapes, Ed25519 availability, and invalid algorithm/input handling with a stubbed WebCrypto.
