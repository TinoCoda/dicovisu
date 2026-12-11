import { useEffect, useRef, useState } from 'react';
import {
  Box, VStack, HStack, Input, Button, useToast, Container, Heading, Text, FormControl, FormLabel,
  Checkbox, Textarea, Spinner, Center, Alert, AlertIcon, Badge, Divider,
  AlertDialog, AlertDialogOverlay, AlertDialogContent, AlertDialogHeader, AlertDialogBody, AlertDialogFooter,
} from '@chakra-ui/react';
import { useNavigate, useParams } from 'react-router-dom';
import { useEntryStore } from '../store/entries';
import { useLanguageStore } from '../store/languages';
import SenseForm from '../components/SenseForm';
import {
  emptySenseForm, senseToForm, formToSense, senseFormErrors, headwordWarnings, splitList, normalizeKey,
} from '../utils/entryUtils';

function SenseEditor({ entry, sense, number, onSaved, onAskDelete, canDelete }) {
  const toast = useToast();
  const updateSense = useEntryStore((s) => s.updateSense);
  const [form, setForm] = useState(senseToForm(sense));
  const [busy, setBusy] = useState(false);
  const errors = senseFormErrors(form);

  const save = async () => {
    setBusy(true);
    const r = await updateSense(entry._id, sense._id, formToSense(form, { full: true }));
    setBusy(false);
    if (r.success) { toast({ title: `Sens ${number} enregistré`, status: 'success', duration: 2500 }); onSaved?.(); }
    else toast({ title: 'Échec de l’enregistrement', description: r.message, status: 'error', duration: 5000, isClosable: true });
  };

  return (
    <Box border="1px solid" borderColor="border-default" borderRadius="lg" p={4} bg="bg-surface">
      <HStack justify="space-between" mb={3}>
        <Text fontFamily="heading" fontWeight="700" color="blue.400">Sens {number}</Text>
        {sense.merged?.length > 0 && <Badge>fusionné depuis {sense.merged.length}</Badge>}
      </HStack>
      <SenseForm value={form} onChange={setForm} />
      <HStack mt={4} justify="space-between">
        <Button colorScheme="blue" onClick={save} isLoading={busy} isDisabled={errors.length > 0}>Enregistrer ce sens</Button>
        <Button colorScheme="red" variant="outline" onClick={() => onAskDelete(sense, number)} isDisabled={!canDelete}
          title={canDelete ? '' : 'Une entrée garde toujours au moins un sens'}>
          Supprimer ce sens
        </Button>
      </HStack>
    </Box>
  );
}

function EditEntryPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { fetchEntry, updateEntry, addSense, deleteSense } = useEntryStore();
  const entry = useEntryStore((s) => (s.selectedEntry?._id === id ? s.selectedEntry : null));
  const { languages, fetchLanguages } = useLanguageStore();

  const [head, setHead] = useState(null); // { headword, variantsRaw, note, toReview }
  const [newSense, setNewSense] = useState(null);
  const [toDelete, setToDelete] = useState(null);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState('');
  const cancelRef = useRef();

  useEffect(() => { if (languages.length === 0) fetchLanguages(); }, [languages.length, fetchLanguages]);
  useEffect(() => {
    fetchEntry(id).then((r) => { if (!r.success) setLoadError(r.message); });
  }, [id, fetchEntry]);
  useEffect(() => {
    if (entry && !head) {
      setHead({ headword: entry.headword, variantsRaw: (entry.variants || []).join(', '), note: entry.note || '', toReview: !!entry.toReview });
    }
  }, [entry, head]);

  if (loadError) return <Center py={20}><Text color="red.400">{loadError}</Text></Center>;
  if (!entry || !head) return <Center py={20}><Spinner color="blue.400" thickness="3px" /></Center>;

  const keyChanged = normalizeKey(head.headword) !== entry.key;
  const warnings = headwordWarnings(head.headword);
  const toastErr = (title, description) => toast({ title, description, status: 'error', duration: 5000, isClosable: true });

  const saveHead = async () => {
    setBusy(true);
    const r = await updateEntry(id, { headword: head.headword.trim(), variants: splitList(head.variantsRaw), note: head.note, toReview: head.toReview });
    setBusy(false);
    if (r.success) toast({ title: 'Entrée enregistrée', status: 'success', duration: 2500 });
    else toastErr('Échec de l’enregistrement', r.message);
  };

  const addNew = async () => {
    setBusy(true);
    const r = await addSense(id, formToSense(newSense));
    setBusy(false);
    if (r.success) { toast({ title: 'Sens ajouté', status: 'success', duration: 2500 }); setNewSense(null); }
    else toastErr('Échec de l’ajout du sens', r.message);
  };

  const confirmDelete = async () => {
    setBusy(true);
    const r = await deleteSense(id, toDelete.sense._id);
    setBusy(false);
    setToDelete(null);
    if (r.success) toast({ title: 'Sens supprimé', status: 'success', duration: 2500 });
    else toastErr('Échec de la suppression', r.message);
  };

  return (
    <Container maxW="container.md" py={{ base: 4, md: 8 }} px={{ base: 4, md: 6 }}>
      <VStack spacing={{ base: 6, md: 8 }} align="stretch">
        <VStack spacing={1}>
          <Heading fontFamily="heading" fontStyle="italic" fontWeight="500" size={{ base: 'md', md: 'xl' }} textAlign="center" color="text-primary">
            Sôba diambu
          </Heading>
          <Text fontSize="sm" color="text-muted">Modifier l’entrée et ses sens</Text>
        </VStack>

        <Box bg="bg-surface" border="1px solid" borderColor="border-default" borderRadius="lg" p={{ base: 4, md: 6 }}>
          <VStack spacing={4} align="stretch">
            <FormControl>
              <FormLabel fontSize="sm">Entrée</FormLabel>
              <Input size="lg" value={head.headword} onChange={(e) => setHead({ ...head, headword: e.target.value })} />
            </FormControl>
            {keyChanged && (
              <Alert status="error" fontSize="sm" borderRadius="md">
                <AlertIcon />Seule la graphie peut changer (casse, accents) : la clé « {entry.key} » est fixe. Pour un autre mot, créer une autre entrée.
              </Alert>
            )}
            {warnings.map((w) => <Alert key={w} status="warning" fontSize="sm" borderRadius="md"><AlertIcon />{w}</Alert>)}
            <FormControl>
              <FormLabel fontSize="sm">Variantes</FormLabel>
              <Input value={head.variantsRaw} onChange={(e) => setHead({ ...head, variantsRaw: e.target.value })} />
            </FormControl>
            <FormControl>
              <FormLabel fontSize="sm">Note de l’entrée</FormLabel>
              <Textarea minH="60px" value={head.note} onChange={(e) => setHead({ ...head, note: e.target.value })} />
            </FormControl>
            <Checkbox isChecked={head.toReview} onChange={(e) => setHead({ ...head, toReview: e.target.checked })}>À regarder</Checkbox>
            <Button colorScheme="blue" alignSelf="start" onClick={saveHead} isLoading={busy} isDisabled={keyChanged || !head.headword.trim()}>
              Enregistrer l’entrée
            </Button>
          </VStack>
        </Box>

        <Divider />
        {entry.senses.map((s, i) => (
          <SenseEditor key={s._id} entry={entry} sense={s} number={i + 1}
            canDelete={entry.senses.length > 1} onAskDelete={(sense, number) => setToDelete({ sense, number })} />
        ))}

        {newSense ? (
          <Box border="1px dashed" borderColor="blue.400" borderRadius="lg" p={4} bg="bg-surface">
            <Text fontFamily="heading" fontWeight="700" color="blue.400" mb={3}>Nouveau sens {entry.senses.length + 1}</Text>
            <SenseForm value={newSense} onChange={setNewSense} />
            <HStack mt={4}>
              <Button colorScheme="blue" onClick={addNew} isLoading={busy} isDisabled={senseFormErrors(newSense).length > 0}>Ajouter ce sens</Button>
              <Button variant="ghost" onClick={() => setNewSense(null)}>Annuler</Button>
            </HStack>
          </Box>
        ) : (
          <Button variant="outline" onClick={() => setNewSense(emptySenseForm())}>+ Ajouter un sens</Button>
        )}

        <Button variant="ghost" onClick={() => navigate(`/entry/${id}`)}>Retour à l’entrée</Button>
      </VStack>

      <AlertDialog isOpen={!!toDelete} leastDestructiveRef={cancelRef} onClose={() => setToDelete(null)}>
        <AlertDialogOverlay>
          <AlertDialogContent>
            <AlertDialogHeader>Supprimer le sens {toDelete?.number} ?</AlertDialogHeader>
            <AlertDialogBody>
              « {toDelete?.sense.meaning} » sera retiré de l’entrée « {entry.headword} ». Cette action est définitive.
              Les fiches fusionnées dans ce sens seront perdues avec lui.
            </AlertDialogBody>
            <AlertDialogFooter>
              <Button ref={cancelRef} onClick={() => setToDelete(null)}>Annuler</Button>
              <Button colorScheme="red" ml={3} onClick={confirmDelete} isLoading={busy}>Supprimer le sens</Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialogOverlay>
      </AlertDialog>
    </Container>
  );
}

export default EditEntryPage;
