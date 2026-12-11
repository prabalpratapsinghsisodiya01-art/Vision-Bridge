import { Box, Button, Heading, Select, Text, Textarea, VStack } from '@chakra-ui/react';
import { useState } from 'react';
import type { ReportCategory } from '../types/persistence.types';
import { ConfirmAction } from './ConfirmAction';

export interface SafetyActionsProps {
  userId: string;
  counterpartId: string;
  counterpartName: string;
  requestId?: string;
  tripId?: string;
  onReport: (input: { reportedId: string; category: ReportCategory; details?: string }) => Promise<void>;
  onBlock: (blockedId: string) => Promise<void>;
}

const CATEGORIES: { value: ReportCategory; label: string }[] = [
  { value: 'INAPPROPRIATE_BEHAVIOUR', label: 'Inappropriate behaviour' },
  { value: 'DID_NOT_ARRIVE', label: 'Did not arrive' },
  { value: 'MISLEADING_PROFILE', label: 'Misleading profile information' },
  { value: 'HARASSMENT', label: 'Harassment' },
  { value: 'OTHER', label: 'Other' },
];

/** Reporting requires an explicit confirmation step; blocking prevents future matches both ways. */
export function SafetyActions({ counterpartId, counterpartName, onReport, onBlock }: SafetyActionsProps) {
  const [category, setCategory] = useState<ReportCategory>('INAPPROPRIATE_BEHAVIOUR');
  const [details, setDetails] = useState('');

  return (
    <Box as="section" aria-labelledby="safety-heading" borderWidth="1px" borderRadius="lg" p={4} mb={4}>
      <Heading as="h2" id="safety-heading" size="md" mb={3}>Safety</Heading>
      <VStack align="stretch" spacing={3}>
        <Box>
          <Text as="label" htmlFor="report-category" fontSize="sm" fontWeight="semibold">Report {counterpartName}</Text>
          <Select id="report-category" mt={1} value={category} onChange={(e) => setCategory(e.target.value as ReportCategory)}>
            {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </Select>
          <Textarea mt={2} aria-label="Additional details" placeholder="Optional details" value={details} onChange={(e) => setDetails(e.target.value)} />
          <Box mt={2}>
            <ConfirmAction
              label="Report"
              title={`Report ${counterpartName}?`}
              description="This will be sent to the WayMate safety team. False reports may affect your account."
              confirmLabel="Submit report"
              colorScheme="red"
              onConfirm={() => onReport({ reportedId: counterpartId, category, details: details || undefined })}
            />
          </Box>
        </Box>
        <Box>
          <ConfirmAction
            label={`Block ${counterpartName}`}
            title={`Block ${counterpartName}?`}
            description="You will not be matched with each other again. Any active journey should be cancelled separately."
            confirmLabel="Block user"
            colorScheme="red"
            onConfirm={() => onBlock(counterpartId)}
          />
        </Box>
      </VStack>
    </Box>
  );
}
