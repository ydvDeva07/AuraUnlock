# AuraUnlock Native Authentication — phase 1

Development-only Windows x64 COM credential provider and Media Foundation camera probe. The DLL never returns a credential or enables a sign-in tile. Do not register it in Windows. The regular desktop application is unchanged.

## Windows CI
The Native Authentication workflow compiles the DLL and probe with MSVC and runs a fail-closed COM contract test without altering Windows logon settings. A runner does not need a webcam.

From an extracted developer artifact, close the desktop AuraUnlock application and use PowerShell:
```powershell
.\AuraNativeProbe.exe --self-test .\AuraCredentialProvider.dll
.\AuraNativeProbe.exe --camera
.\AuraNativeProbe.exe --capture
```
The last command explicitly opens the first camera to obtain and discard one video sample. It does not enroll or recognize a face, save images, check liveness, use a network, or change Windows credentials. A successful capture only demonstrates camera access in the logged-in session. If no frame arrives, check privacy shutter and camera permissions, or stop the probe.

## Remaining work
- Native offline face matching and independently evaluated anti-spoof/liveness.
- Encrypted enrollment bound to the Windows account, controlled by a trusted native backend, not the Electron renderer.
- A Windows-supported authentication authority capable of validating an interactive logon credential without storing or replaying an account password. Credential providers collect credentials; they do not authorize Windows sessions.
- Account-bound V2 credential tile, secure-desktop camera availability and backend connection.
- Isolated VM testing, recovery with a system credential provider, security review, and rollback before any installation.

Do not treat RGB webcam matching, a successful camera sample, or the COM test as evidence of permission to unlock a Windows session.
