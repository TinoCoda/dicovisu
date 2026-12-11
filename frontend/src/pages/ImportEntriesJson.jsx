import { useEffect, useState } from 'react';
import {
  Box, Container, VStack, Heading, Button, Text, useToast, Progress, Alert, AlertIcon, AlertTitle,
  AlertDescription, Badge, Table, Thead, Tbody, Tr, Th, Td, HStack, FormControl, FormLabel, FormHelperText,
  Accordion, AccordionItem, AccordionButton, AccordionPanel, AccordionIcon, Input,
} from '@chakra-ui/react';
import { MdUpload } from 'react-icons/md';
import Select from 'react-select';
import { useNavigate } from 'react-router-dom';
import { useLanguageStore } from '../store/languages';
import { useEntryStore } from '../store/entries';
import { useAuthStore } from '../store/authStore';
import { isSuperAdmin } from '../utils/roles';
import { useReactSelectStyles } from '../utils/reactSelectTheme';
import { normalizeImport, buildImportPlan, summarizePlan, normalizeKey } from '../utils/entryUtils';

const ACTION = {
  create: { label: 'va créer', color: 'green' },
  'add-senses': { label: 'va ajouter un sens', color: 'blue' },
  nothing: { label: 'déjà présent', color: 'gray' },
};
const SHOWN_ROWS = 300;

function ImportEntriesJson() {
  const [fileName, setFileName] = useState('');
  const [json, setJson] = useState(null);
  const [defaultLanguages, setDefaultLanguages] = useState([]);
  const [plan, setPlan] = useState(null);
  const [parseErrors, setParseErrors] = useState([]);
  const [analysing, setAnalysing] = useState(false);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [results, setResults] = useState(null);

  const toast = useToast();
  const navigate = useNavigate();
  const selectStyles = useReactSelectStyles();
  const { languages, fetchLanguages } = useLanguageStore();
  const { addEntry, addSense, findByHeadwords } = useEntryStore();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const roles = useAuthStore((s) => s.roles);

  useEffect(() => { fetchLanguages(); }, [fetchLanguages]);
  useEffect(() => {
    if (!isAuthenticated || !isSuperAdmin(roles)) {
      toast({ title: 'Accès refusé', description: 'Réservé au superadmin.', status: 'error', duration: 3000, isClosable: true });
      navigate('/');
    }
  }, [isAuthenticated, roles, navigate, toast]);

  const invalidate = () => { setPlan(null); setResults(null); setProgress(0); };

  const handleFile = (event) => {
    const file = event.target.files[0];
    if (!file) return;
    invalidate();
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        setJson(JSON.parse(e.target.result));
        setFileName(file.name);
      } catch (error) {
        setJson(null); setFileName('');
        toast({ title: 'Fichier illisible', description: error.message, status: 'error', duration: 5000, isClosable: true });
      }
    };
    reader.readAsText(file);
  };

  const defaults = defaultLanguages.map((o) => o.value);

  const analyse = async () => {
    setAnalysing(true);
    setResults(null);
    try {
      const { items, errors } = normalizeImport(json, defaults);
      setParseErrors(errors);
      const existing = await findByHeadwords(items.map((i) => i.headword), normalizeKey);
      setPlan(buildImportPlan(items, existing));
    } catch (error) {
      setPlan(null);
      toast({ title: 'Analyse impossible', description: error.message, status: 'error', duration: 6000, isClosable: true });
    }
    setAnalysing(false);
  };

  const run = async () => {
    const todo = plan.filter((p) => p.action !== 'nothing');
    setRunning(true);
    setProgress(0);
    const out = { created: [], senseAdded: [], failed: [] };
    for (let i = 0; i < todo.length; i++) {
      const p = todo[i];
      try {
        if (p.action === 'create') {
          const r = await addEntry({ headword: p.headword, variants: p.variants, senses: p.senses });
          if (r.success) out.created.push(p.headword);
          else if (r.conflict) {
            // Appeared since the analysis (or another import line): add the senses instead of failing.
            for (const s of p.senses) {
              const a = await addSense(r.existing[0]._id, s);
              if (!a.success) throw new Error(a.message);
            }
            out.senseAdded.push(`${p.headword} (+${p.senses.length})`);
          } else throw new Error(r.message);
        } else {
          for (const s of p.senses) {
            const a = await addSense(p.targetId, s);
            if (!a.success) throw new Error(a.message);
          }
          out.senseAdded.push(`${p.headword} (+${p.senses.length})`);
        }
      } catch (error) {
        out.failed.push({ word: p.headword, error: error.message });
      }
      setProgress(((i + 1) / todo.length) * 100);
    }
    setResults(out);
    setRunning(false);
    toast({
      title: 'Import terminé',
      description: `${out.created.length} entrée(s) créée(s), ${out.senseAdded.length} entrée(s) enrichie(s), ${out.failed.length} échec(s).`,
      status: out.failed.length ? 'warning' : 'success', duration: 6000, isClosable: true,
    });
  };

  const summary = plan ? summarizePlan(plan) : null;

  return (
    <Container maxW="container.lg" py={{ base: 4, md: 8 }}>
      <VStack spacing={6} align="stretch">
        <Heading fontFamily="heading" fontStyle="italic" fontWeight="500" size="lg" color="text-primary">Import JSON</Heading>
        <Text fontSize="sm" color="text-muted">
          Ancien format à plat <code>{'[{ word, meaning, language, … }]'}</code> ou nouveau format{' '}
          <code>{'[{ headword, senses: [{ meaning, language, … }] }]'}</code>. Un mot qui existe déjà reçoit un sens de plus au lieu d’une erreur.
        </Text>

        <Box bg="bg-surface" border="1px solid" borderColor="border-default" borderRadius="lg" p={5}>
          <VStack align="stretch" spacing={4}>
            <FormControl>
              <FormLabel>1. Fichier JSON</FormLabel>
              <Input type="file" accept="application/json,.json" onChange={handleFile} p={1} />
              {fileName && <FormHelperText>{fileName}</FormHelperText>}
            </FormControl>
            <FormControl>
              <FormLabel>2. Langue par défaut (codes Guthrie)</FormLabel>
              <Select isMulti styles={selectStyles} placeholder="Pour les lignes sans code de langue…"
                options={languages.map((l) => ({ value: l.code, label: l.code }))}
                value={defaultLanguages} onChange={(o) => { setDefaultLanguages(o || []); invalidate(); }} />
              <FormHelperText>Utilisée seulement quand un sens n’a pas de champ language.</FormHelperText>
            </FormControl>
            <Button leftIcon={<MdUpload />} colorScheme="blue" onClick={analyse} isLoading={analysing} isDisabled={!json || running}>
              3. Analyser (rien n’est écrit)
            </Button>
          </VStack>
        </Box>

        {parseErrors.length > 0 && (
          <Alert status="warning" flexDirection="column" alignItems="start" borderRadius="md">
            <HStack><AlertIcon /><AlertTitle>{parseErrors.length} ligne(s) ignorée(s)</AlertTitle></HStack>
            <AlertDescription fontSize="sm" maxH="140px" overflowY="auto" w="100%">
              {parseErrors.slice(0, 100).map((e, i) => <Text key={i}>n° {e.index + 1} : {e.message}</Text>)}
            </AlertDescription>
          </Alert>
        )}

        {plan && (
          <Box bg="bg-surface" border="1px solid" borderColor="border-default" borderRadius="lg" p={5} data-testid="preview">
            <HStack spacing={3} wrap="wrap" mb={3}>
              <Badge colorScheme="green" p={1}>{summary.create} à créer</Badge>
              <Badge colorScheme="blue" p={1}>{summary['add-senses']} à enrichir</Badge>
              <Badge p={1}>{summary.nothing} déjà présents</Badge>
              <Text fontSize="sm" color="text-muted">{summary.senses} sens à écrire</Text>
            </HStack>
            <Box maxH="360px" overflow="auto">
              <Table size="sm">
                <Thead position="sticky" top={0} bg="bg-surface" zIndex={1}>
                  <Tr><Th>Mot</Th><Th>Action</Th><Th>Sens</Th></Tr>
                </Thead>
                <Tbody>
                  {plan.slice(0, SHOWN_ROWS).map((p) => (
                    <Tr key={p.key}>
                      <Td fontWeight="600">{p.headword}{p.homographs > 1 && <Text as="span" fontSize="xs" color="orange.400"> (→ {p.targetLabel}, {p.homographs} homographes)</Text>}</Td>
                      <Td><Badge colorScheme={ACTION[p.action].color}>{ACTION[p.action].label}</Badge></Td>
                      <Td fontSize="sm">
                        {p.senses.map((s) => `${s.meaning} [${s.language.join(', ')}]`).join(' · ')}
                        {p.skipped > 0 && p.action !== 'nothing' && <Text as="span" color="text-muted"> ({p.skipped} déjà présent{p.skipped > 1 ? 's' : ''})</Text>}
                      </Td>
                    </Tr>
                  ))}
                </Tbody>
              </Table>
              {plan.length > SHOWN_ROWS && <Text fontSize="xs" color="text-muted" p={2}>… et {plan.length - SHOWN_ROWS} autres lignes (toutes seront traitées).</Text>}
            </Box>
            <Button mt={4} colorScheme="green" onClick={run} isLoading={running}
              isDisabled={summary.create + summary['add-senses'] === 0}>
              4. Importer ({summary.create + summary['add-senses']} mot{summary.create + summary['add-senses'] > 1 ? 's' : ''}, {summary.senses} sens)
            </Button>
          </Box>
        )}

        {(running || results) && <Progress value={progress} borderRadius="full" hasStripe isAnimated={running} />}

        {results && (
          <Accordion allowMultiple defaultIndex={results.failed.length ? [2] : []}>
            <ResultItem title={`${results.created.length} entrée(s) créée(s)`} color="green.400" items={results.created} />
            <ResultItem title={`${results.senseAdded.length} entrée(s) enrichie(s)`} color="blue.400" items={results.senseAdded} />
            <ResultItem title={`${results.failed.length} échec(s)`} color="red.400" items={results.failed.map((f) => `${f.word} : ${f.error}`)} />
          </Accordion>
        )}
      </VStack>
    </Container>
  );
}

function ResultItem({ title, color, items }) {
  return (
    <AccordionItem>
      <AccordionButton><Box flex="1" textAlign="left" color={color} fontWeight="600">{title}</Box><AccordionIcon /></AccordionButton>
      <AccordionPanel maxH="200px" overflowY="auto">
        {items.length === 0 ? <Text fontSize="sm" color="text-muted">Aucun.</Text> : items.map((t, i) => <Text key={i} fontSize="sm">{t}</Text>)}
      </AccordionPanel>
    </AccordionItem>
  );
}

export default ImportEntriesJson;
