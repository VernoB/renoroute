import { Redirect } from 'expo-router';

/** Native OAuth finishes in the auth session. This screen must not consume the code. */
export default function AuthCallbackRoute() {
  return <Redirect href="/(auth)/sign-in" />;
}
