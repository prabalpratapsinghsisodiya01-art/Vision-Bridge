import { Alert, AlertDescription, AlertIcon, Box, Button, Heading, Text } from '@chakra-ui/react';
import type { useAuthUser } from '../hooks/useAuthUser';

export function AuthGate({ auth, children }: { auth: ReturnType<typeof useAuthUser>; children: React.ReactNode }) {
  if (auth.loading) return <Text>Checking sign-in…</Text>;

  if (!auth.configured) {
    return (
      <Alert status="warning" borderRadius="md" alignItems="flex-start">
        <AlertIcon />
        <AlertDescription>
          <Heading size="sm" mb={2}>Firebase is not configured</Heading>
          <Text fontSize="sm">Set NEXT_PUBLIC_FIREBASE_API_KEY, NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN and NEXT_PUBLIC_FIREBASE_PROJECT_ID in .env.local, then restart the dev server.</Text>
        </AlertDescription>
      </Alert>
    );
  }

  if (!auth.user) {
    return (
      <Box>
        <Heading size="sm" mb={2}>Sign in to continue</Heading>
        <Text mb={3} fontSize="sm">Use your existing WayMate account for both traveller and volunteer use.</Text>
        <Button colorScheme="teal" onClick={auth.signIn}>Sign in</Button>
        {auth.error && <Text color="red.600" mt={2} fontSize="sm" role="alert">{auth.error}</Text>}
      </Box>
    );
  }
  return <>{children}</>;
}
