import { Box, Text } from '@chakra-ui/react';
import type { ReactNode } from 'react';

export function StatusPill({ label, tone = 'gray' }: { label: string; tone?: 'gray' | 'green' | 'orange' | 'red' | 'blue' }) {
  const palette = {
    gray: { bg: 'gray.100', fg: 'gray.800' },
    green: { bg: 'green.100', fg: 'green.800' },
    orange: { bg: 'orange.100', fg: 'orange.800' },
    red: { bg: 'red.100', fg: 'red.800' },
    blue: { bg: 'blue.100', fg: 'blue.800' },
  }[tone];
  return (
    <Box as="span" role="status" aria-label={`Status: ${label}`} bg={palette.bg} color={palette.fg} px={2} py={1} borderRadius="md" fontSize="sm" fontWeight="semibold">
      {label}
    </Box>
  );
}

export function Section({ title, id, children }: { title: string; id: string; children: ReactNode }) {
  return (
    <Box as="section" aria-labelledby={id} borderWidth="1px" borderRadius="lg" p={4} mb={4}>
      <Text as="h2" id={id} fontSize="lg" fontWeight="bold" mb={3}>
        {title}
      </Text>
      {children}
    </Box>
  );
}

export function EmptyState({ message }: { message: string }) {
  return (
    <Text color="gray.600" fontSize="sm">
      {message}
    </Text>
  );
}
