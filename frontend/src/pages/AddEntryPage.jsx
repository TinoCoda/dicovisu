import { useEffect, useState } from 'react';
import {
  Box, Container, Text, VStack, Heading, Input, Button, useToast, Alert, AlertIcon,
  AlertTitle, AlertDescription, FormControl, FormLabel, HStack, Radio, RadioGroup, Divider,
} from '@chakra-ui/react';
import { useNavigate } from 'react-router-dom';
import { useEntryStore } from '../store/entries';
import { useLanguageStore } from '../store/languages';
import SenseForm from '../components/SenseForm';
import { LanguageBadges } from '../components/EntryContent';
import { emptySenseForm, formToSense, senseFormErrors, headwordWarnings, splitList, entryLabel } from '../utils/entryUtils';

function AddEntryPage() {
  const [headword, setHeadword] = useState('');
  const [variantsRaw, setVariantsRaw] = useState('');
  const [sense, setSense] = useState(emptySenseForm());
  const [conflict, setConflict] = useState(null); // existing entries sharing the key
  const [targetId, setTargetId] = useState('');
  const [busy, setBusy] = useState(false);

  const toast = useToast();
  const navigate = useNavigate();
  const { addEntry, addSense } = useEntryStore();
  const { languages, fetchLanguages } = useLanguageStore();

  useEffect(() => { if (languages.length === 0) fetchLanguages(); }, [languages.length, fetchLanguages]);

  const warnings = headwordWarnings(headword);
  const problems = senseFormErrors(sense);
  if (!headword.trim()) problems.unshift('Le mot (entrée) est obligatoire.');

  const reset = () => { setHeadword(''); setVariantsRaw(''); setSense(emptySenseForm()); setConflict(null); setTargetId(''); };
  const fail = (title, description) => toast({ title, description, status: 'error', duration: 5000, isClosable: true });

  const submit = async () => {
    setBusy(true);
    const r = await addEntry({ headword: headword.trim(), variants: splitList(variantsRaw), senses: [formToSense(sense)] });
    setBusy(false);
    if (r.success) {
      toast({ title: 'Entrée ajoutée', status: 'success', duration: 3000 });
      navigate(`/entry/${r.data._id}`);
      reset();
    } else if (r.conflict) {
      setConflict(r.existing);
      setTargetId(r.existing[0]?._id || '');
    } else {
      fail('Échec de l’ajout', r.message);
    }
  };

  const addToExisting = async () => {
    setBusy(true);
    const r = await addSense(targetId, formToSense(sense));
    setBusy(false);
    if (r.success) {
      toast({ title: 'Sens ajouté à l’entrée existante', status: 'success', duration: 3000 });
      navigate(`/entry/${targetId}`);
      reset();
    } else fail('Échec de l’ajout du sens', r.message);
  };

  const createHomograph = async () => {
    setBusy(true);
    const r = await addEntry({ headword: headword.trim(), variants: splitList(variantsRaw), senses: [formToSense(sense)] }, { newHomograph: true });
    setBusy(false);
    if (r.success) {
      toast({ title: `Homographe créé : ${entryLabel(r.data)}`, status: 'success', duration: 3000 });
      navigate(`/entry/${r.data._id}`);
      reset();
    } else fail('Échec de la création', r.message);
  };

  return (
    <Container maxW="container.sm" px={{ base: 4, md: 6 }} py={{ base: 4, md: 8 }}>
      <VStack spacing={{ base: 6, md: 8 }}>
        <VStack spacing={1}>
          <Heading as="h1" fontFamily="heading" fontStyle="italic" fontWeight="500" size={{ base: 'lg', md: 'xl' }} textAlign="center" color="text-primary">
            Longa diambu dyampa
          </Heading>
          <Text fontSize="sm" color="text-muted">Ajouter une entrée avec son premier sens</Text>
        </VStack>

        <Box w="full" bg="bg-surface" border="1px solid" borderColor="border-default" p={{ base: 4, md: 6 }} rounded="lg">
          <VStack spacing={4} align="stretch">
            <FormControl isRequired>
              <FormLabel fontSize="sm">Entrée (sans accents ni voyelles doublées)</FormLabel>
              <Input value={headword} onChange={(e) => { setHeadword(e.target.value); setConflict(null); }} size="lg" />
            </FormControl>
            {warnings.map((w) => (
              <Alert key={w} status="warning" fontSize="sm" borderRadius="md"><AlertIcon />{w}</Alert>
            ))}
            <FormControl>
              <FormLabel fontSize="sm">Variantes</FormLabel>
              <Input placeholder="séparées par une virgule" value={variantsRaw} onChange={(e) => setVariantsRaw(e.target.value)} />
            </FormControl>
            <Divider />
            <Text fontWeight="600" color="text-primary">Sens 1</Text>
            <SenseForm value={sense} onChange={(v) => { setSense(v); setConflict(null); }} />

            {problems.length > 0 && (
              <Text fontSize="sm" color="text-muted">{problems.join(' ')}</Text>
            )}

            {conflict && (
              <Alert status="info" flexDirection="column" alignItems="stretch" borderRadius="md" data-testid="conflict">
                <HStack><AlertIcon /><AlertTitle>Cette entrée existe déjà</AlertTitle></HStack>
                <AlertDescription>
                  <RadioGroup value={targetId} onChange={setTargetId} mt={2}>
                    <VStack align="stretch" spacing={2}>
                      {conflict.map((e) => (
                        <Radio key={e._id} value={e._id}>
                          <Text as="span" fontWeight="600">{entryLabel(e)}</Text>
                          {(e.senses || []).map((s, i) => (
                            <HStack key={s._id || i} ml={2} spacing={2}>
                              <Text as="span" fontSize="sm">{i + 1}. {s.meaning}</Text>
                              <LanguageBadges codes={s.language} />
                            </HStack>
                          ))}
                        </Radio>
                      ))}
                    </VStack>
                  </RadioGroup>
                  <VStack align="stretch" mt={4} spacing={2}>
                    <Button colorScheme="blue" onClick={addToExisting} isLoading={busy} isDisabled={problems.length > 0 || !targetId}>
                      Ajouter un sens à cette entrée
                    </Button>
                    <Button variant="outline" onClick={createHomograph} isLoading={busy} isDisabled={problems.length > 0}>
                      Créer un homographe distinct (même graphie, mot différent)
                    </Button>
                  </VStack>
                </AlertDescription>
              </Alert>
            )}

            {!conflict && (
              <Button colorScheme="blue" onClick={submit} isLoading={busy} isDisabled={problems.length > 0} size="lg" h="56px">
                Ajouter l’entrée
              </Button>
            )}
          </VStack>
        </Box>
      </VStack>
    </Container>
  );
}

export default AddEntryPage;
