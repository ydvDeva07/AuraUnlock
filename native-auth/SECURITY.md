# Security and release status

AuraUnlock is a development prototype. The native Credential Provider enumerates no sign-in credentials and has no installer. Do not register it or disable a system credential provider.

## Trust boundary

- Desktop biometric matching and native camera capture are separate from Windows session authorization.
- A renderer, camera frame, similarity score, or IPC response must never be accepted as a Windows credential by itself.
- A future sign-in mechanism must explicitly enroll the intended account, verify strong liveness and identity, reject replay and tampering, and use a Windows-supported authorization mechanism. AuraUnlock must not collect, retain, or replay Windows passwords or PINs. Windows's own recovery methods must remain available.
- Keep password/PIN recovery and all system security protections intact. Test in a disposable Windows VM before any installation.
- Code signing verifies provenance and integrity, not facial recognition security. Microsoft signing for a custom protected-LSA plug-in is a separate process.

## Privacy

The current desktop prototype downloads recognition model assets from the model host and processes webcam input locally. The native diagnostic reads and discards a sample only when explicitly requested; it does not enroll faces. Do not commit profiles, passwords, PINs, private keys, or .env files. Review third-party dependencies and their licences before distribution.

## Code signing policy (proposed)

SignPath Foundation application is planned, not approved. The native signing-readiness workflow builds from the main branch on GitHub-hosted Windows and defaults to unsigned development artifacts. Signing submissions require a configured official project and explicit manual approval. Signed artifacts remain development-only until an independent security review and real end-to-end testing. Author, reviewer and release approver: repository maintainer [ydvDeva07](https://github.com/ydvDeva07). Require MFA. All signing requests require explicit review. The MIT license applies only to the project's own source; third-party code and models retain their respective terms.

Report suspected vulnerabilities privately to the project maintainer via GitHub security advisories, if enabled. Do not post passwords or biometric samples in public issues.

## Passwordless Windows sign-in milestones

- Native webcam capture: demonstrated on the target laptop.
- Native provider: compile and fail-closed tests; not registered.
- SignPath: standard executable/DLL signing, pending eligibility and approval.
- Windows authorization backend: blocked pending a Microsoft-supported trust path. In protected LSA, custom authentication packages require Microsoft signing; Partner Center LSA submissions require an organizational EV certificate.
- Before deployment: obtain independent security review, test randomized liveness and spoof resistance in a disposable VM, verify correct Windows account binding, recovery, failure handling and rollback. Never represent a successful face match as a Windows unlock.

References:
- https://learn.microsoft.com/en-us/windows/win32/secauthn/credential-providers-in-windows
- https://learn.microsoft.com/en-us/windows-hardware/drivers/dashboard/file-signing-reqs
- https://signpath.org/terms
