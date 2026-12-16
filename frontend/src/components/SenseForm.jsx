import { useEffect, useId, useState } from 'react';
import {
  VStack, HStack, Input, Textarea, Box, FormControl, FormLabel, FormHelperText, Select as NativeSelect, Button, Badge, Text, Wrap, WrapItem,
  Tag, TagLabel, TagCloseButton,
} from '@chakra-ui/react';
import Select from 'react-select';
import { useLanguageStore } from '../store/languages';
import { useReactSelectStyles } from '../utils/reactSelectTheme';
import { fetchEntriesEndpoint } from '../api/entries/entryApi';
import { RELATIONSHIP_LABELS, RELATIONSHIP_TYPES, addRelation } from '../utils/entryUtils';

// "Liens" of one sense: existing links (removable) + free-text target word (with headword suggestions) and a type.
// Links to words that do not exist yet are allowed, so the word is never forced to be a suggestion.
function RelationsField({ value, onChange }) {
  const [word, setWord] = useState('');
  const [type, setType] = useState('synonym');
  const [suggestions, setSuggestions] = useState([]);
  const links = value || [];

  useEffect(() => {
    const q = word.trim();
    if (q.length < 2) { setSuggestions([]); return undefined; }
    let live = true;
    const t = setTimeout(() => {
      fetchEntriesEndpoint({ q, limit: 8 })
        .then((r) => { if (live) setSuggestions([...new Set((r.data || []).map((e) => e.headword))]); })
        .catch(() => { if (live) setSuggestions([]); });
    }, 250);
    return () => { live = false; clearTimeout(t); };
  }, [word]);

  const add = () => {
    const next = addRelation(links, word, type);
    if (next !== links) onChange(next);
    setWord('');
  };
  const listId = `rel-suggestions-${useId()}`;

  return (
    <FormControl>
      <FormLabel fontSize="sm">Liens</FormLabel>
      {links.length === 0 ? (
        <Text fontSize="sm" color="text-muted" mb={2}>Aucun lien.</Text>
      ) : (
        <Wrap spacing={2} mb={2}>
          {links.map((r, i) => (
            <WrapItem key={r._id || `${r.relationshipType}-${r.word}-${i}`}>
              <Tag size="md" borderRadius="md" variant="subtle">
                <Badge mr={2}>{RELATIONSHIP_LABELS[r.relationshipType] || r.relationshipType}</Badge>
                <TagLabel fontWeight="bold">{r.word}</TagLabel>
                <TagCloseButton aria-label={`Retirer le lien ${r.word}`} onClick={() => onChange(links.filter((_, k) => k !== i))} />
              </Tag>
            </WrapItem>
          ))}
        </Wrap>
      )}
      <HStack align="start" flexWrap={{ base: 'wrap', md: 'nowrap' }}>
        <Input placeholder="mot lié (tel qu’écrit dans le dico)" value={word} list={listId}
          onChange={(e) => setWord(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
        <datalist id={listId}>{suggestions.map((h) => <option key={h} value={h} />)}</datalist>
        <NativeSelect value={type} onChange={(e) => setType(e.target.value)} maxW={{ md: '260px' }} aria-label="Type de lien">
          {RELATIONSHIP_TYPES.map((t) => <option key={t} value={t}>{RELATIONSHIP_LABELS[t]}</option>)}
        </NativeSelect>
        <Button onClick={add} isDisabled={!word.trim()} flexShrink={0}>Ajouter un lien</Button>
      </HStack>
      <FormHelperText>Le mot peut ne pas exister encore dans le dictionnaire. Les liens sont enregistrés avec « Enregistrer ce sens ».</FormHelperText>
    </FormControl>
  );
}

// Controlled form for one sense. `value` / `onChange` use the shape of senseToForm().
function SenseForm({ value, onChange }) {
  const { languages } = useLanguageStore();
  const selectStyles = useReactSelectStyles();
  const set = (patch) => onChange({ ...value, ...patch });
  const codes = languages.map((l) => l.code);
  // Codes already on the sense but unknown to the language store stay selectable.
  const options = [...new Set([...codes, ...value.language])].map((c) => ({ value: c, label: c }));

  return (
    <VStack spacing={3} align="stretch">
      <FormControl isRequired>
        <FormLabel fontSize="sm">Sens (glose)</FormLabel>
        <Input value={value.meaning} onChange={(e) => set({ meaning: e.target.value })} />
      </FormControl>
      <FormControl>
        <FormLabel fontSize="sm">Autres traductions</FormLabel>
        <Input placeholder="séparées par une virgule ou un point-virgule" value={value.translationsRaw}
          onChange={(e) => set({ translationsRaw: e.target.value })} />
      </FormControl>
      <FormControl isRequired>
        <FormLabel fontSize="sm">Langues (codes Guthrie)</FormLabel>
        <Box>
          <Select isMulti options={options} placeholder="H131, H16c…" styles={selectStyles}
            value={value.language.map((c) => ({ value: c, label: c }))}
            onChange={(opts) => set({ language: (opts || []).map((o) => o.value) })} />
        </Box>
      </FormControl>
      <FormControl>
        <FormLabel fontSize="sm">Forme tonale</FormLabel>
        <Input value={value.tonalForm} onChange={(e) => set({ tonalForm: e.target.value })} />
        <FormHelperText>Graphie avec les tons et accents. Voyelle longue = montant puis descendant.</FormHelperText>
      </FormControl>
      <FormControl>
        <FormLabel fontSize="sm">Note (ton, usage)</FormLabel>
        <Textarea minH="60px" value={value.note} onChange={(e) => set({ note: e.target.value })} />
      </FormControl>
      <FormControl>
        <FormLabel fontSize="sm">Description</FormLabel>
        <Textarea minH="80px" value={value.description} onChange={(e) => set({ description: e.target.value })} />
      </FormControl>
      <FormControl>
        <FormLabel fontSize="sm">Exemples</FormLabel>
        <Textarea minH="100px" value={value.example} onChange={(e) => set({ example: e.target.value })} />
        <FormHelperText>Format : phrase en kikongo(CODE). Traduction.</FormHelperText>
      </FormControl>
      <RelationsField value={value.relatedWords} onChange={(relatedWords) => set({ relatedWords })} />
    </VStack>
  );
}

export default SenseForm;
