# InstantX owner panel

Public static interface for the InstantX access-key service. Administration requires
the owner's login. First-time setup requires a separate private bootstrap code.
No passwords, setup codes, license database or signing keys are included here.

Each personal key is issued for Windows or Mac and binds to one installation.
Only the configured owner can create, revoke, restore or renew keys.
The browser keeps its session token in memory; refresh or close the page to discard it.
The HTTPS API and database run separately on Neon. This site uses GitHub Pages.
