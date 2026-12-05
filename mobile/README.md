# SmartFin: the phone app

The app for the App Store (and later Google Play), built with Expo (React
Native, TypeScript). It talks to the same server as the site; the contract is
in [`docs/app-api.md`](../docs/app-api.md).

So far: sign-in and the home screen.

## Running it on a Mac

Once: install Xcode from the App Store, open it, and let it install the iOS
platform. Install Node 22 from nodejs.org.

```bash
cd mobile
npm install
npx expo start --ios
```

The iPhone simulator opens with the app in it. The app talks to the live
server, so sign in with a real account.

To point it at another server: `EXPO_PUBLIC_API_URL=http://localhost:8080 npx expo start --ios`.

## Checks

```bash
npm run typecheck
npm test
```

`npm test` covers `src/lib/api.ts`: how the session is kept, renewed and
ended, and what each kind of failure becomes.

## Where things are

- `src/app/`: the screens; every file is a screen (Expo Router)
- `src/lib/api.ts`: the one place that talks to the server
- `src/lib/session.ts`: the session in the phone's Keychain
- `src/lib/auth.tsx`: who is signed in, and the `api` every screen uses
- `src/theme.ts`: the site's colours, light and dark
- `src/ui/T.tsx`: Hebrew text: Rubik, right-to-left
