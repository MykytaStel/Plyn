# PDF fallback fixtures (EXP-05)

Both PDFs are original synthetic test data. No real reader document or third-party text is included.

- synthetic-image-only.pdf: first clean Ukrainian page from the local EXP-05 experiment, drawn at 1500×1900 pixels using Pillow/DejaVu Sans 40px and saved as a single 150dpi image-only PDF. pdftotext returns no non-whitespace characters. The hand-written text covers water, clouds, a hedgehog and soil.
- synthetic-password.pdf: password-protected copy produced using Ghostscript's pdfwrite, 128-bit PDF encryption R3. Synthetic known user password plyn-fixture-reader, owner password plyn-fixture-owner. pdfinfo fails without the user password and confirms one encrypted page with it. Plyn does not ask for either password; the fixture only verifies PasswordException is not mistaken for a scan.

Generation commands are optional and are not needed to run tests. Keep the frozen files instead of regenerating metadata-dependent PDFs. The whitespace-only valid PDF and corrupted PDF fixture are prepared in memory by browser tests. A normal text-layer PDF is the recovery control.

Frozen SHA256:
- 6c3923383f02be5c6938c3d40379b5d38637e711ae615e59976f37552033f557 image-only.
- 2b31775310b38482c264d476d2c5c98872194eb776d88367bfeb4781f492c39a password-protected.
