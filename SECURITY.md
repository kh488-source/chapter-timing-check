# Safe use and reporting

Use invented markers when testing. Notes, accepted JSON, text outputs, terminal history, temporary files, browser session restoration, copied text and printed reports can contain sensitive titles. Local processing is not secure deletion or protection from an untrusted browser, extension, shell or operating system.

The tool accepts text, not video files or scripts. CLI validation failures do not echo titles. The page inserts output as text, includes a restrictive local content policy and makes no application network requests. Treat output as user-provided plain text, never trusted shell, HTML, markup or spreadsheet instructions. Do not redirect output to the input filename: the shell may truncate it before validation.

For a security problem, use a verified private maintainer channel if one is available. Otherwise request a private contact without posting the sensitive details publicly. Include the version, interface and a synthetic example only. Never send credentials, project files or client footage. No dedicated inbox, response SLA or bug bounty is implied.
