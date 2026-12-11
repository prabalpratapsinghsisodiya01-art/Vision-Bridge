import { AlertDialog, AlertDialogBody, AlertDialogContent, AlertDialogFooter, AlertDialogHeader, AlertDialogOverlay, Button, useDisclosure } from '@chakra-ui/react';
import { useRef, useState } from 'react';

/** Confirmation gate for destructive actions (report, block, end trip, cancel). */
export function ConfirmAction({
  label, title, description, confirmLabel, onConfirm, colorScheme = 'red', isDisabled,
}: {
  label: string; title: string; description: string; confirmLabel: string;
  onConfirm: () => Promise<void> | void; colorScheme?: string; isDisabled?: boolean;
}) {
  const { isOpen, onOpen, onClose } = useDisclosure();
  const cancelRef = useRef<HTMLButtonElement>(null);
  const [busy, setBusy] = useState(false);

  const confirm = async () => {
    setBusy(true);
    try {
      await onConfirm();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button colorScheme={colorScheme} variant="outline" onClick={onOpen} isDisabled={isDisabled}>{label}</Button>
      <AlertDialog isOpen={isOpen} leastDestructiveRef={cancelRef} onClose={onClose} isCentered>
        <AlertDialogOverlay>
          <AlertDialogContent role="alertdialog">
            <AlertDialogHeader fontSize="lg">{title}</AlertDialogHeader>
            <AlertDialogBody>{description}</AlertDialogBody>
            <AlertDialogFooter>
              <Button ref={cancelRef} onClick={onClose}>Cancel</Button>
              <Button colorScheme={colorScheme} onClick={confirm} ml={3} isLoading={busy}>{confirmLabel}</Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialogOverlay>
      </AlertDialog>
    </>
  );
}
