import { VStack, Input, Textarea, Box, FormControl, FormLabel, FormHelperText } from '@chakra-ui/react';
import Select from 'react-select';
import { useLanguageStore } from '../store/languages';
import { useReactSelectStyles } from '../utils/reactSelectTheme';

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
    </VStack>
  );
}

export default SenseForm;
