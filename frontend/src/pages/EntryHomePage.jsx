import { useEffect, useState, useRef } from 'react';
import { VStack, Select as ChakraSelect, Text, Badge, Box } from '@chakra-ui/react';
import { baseStore } from '../store/global';
import { useEntryStore } from '../store/entries';
import { useLanguageStore } from '../store/languages';
import { useCountryStore } from '../store/countries';
import SearchBar from '../components/SearchBar';
import EntrySearchResult from '../components/EntrySearchResult';

const PAGE = 50;

const EntryHomePage = () => {
  const { entries, total, page, pages, loading, fetchEntries, setSelectedEntry } = useEntryStore();
  const { languages, fetchLanguages } = useLanguageStore();
  const [query, setQuery] = useState('');
  const [selectedLanguage, setSelectedLanguage] = useState('');
  const [error, setError] = useState('');
  const lastQuery = useRef(null);

  useEffect(() => {
    if (languages.length === 0) fetchLanguages();
    if (useCountryStore.getState().countries.length === 0) useCountryStore.getState().fetchCountries();
    if (entries.length === 0) handleSearch('');
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSearch = async (q) => {
    const trimmed = (q || '').trim();
    if (lastQuery.current === trimmed && useEntryStore.getState().entries.length) return;
    lastQuery.current = trimmed;
    setQuery(trimmed);
    const r = await fetchEntries({ q: trimmed, page: 1, limit: PAGE });
    setError(r.success ? '' : r.message);
  };

  const handleMore = async () => {
    const r = await fetchEntries({ q: query, page: page + 1, limit: PAGE, append: true });
    if (!r.success) setError(r.message);
  };

  const handleLanguageChange = (e) => {
    setSelectedLanguage(e.target.value);
    baseStore.getState().setLanguage(e.target.value);
  };

  // The API has no language filter yet: filter the entries already loaded (an entry matches when one of its senses does).
  const shown = selectedLanguage
    ? entries.filter((e) => e.senses?.some((s) => s.language?.includes(selectedLanguage)))
    : entries;

  return (
    <VStack spacing={6} pt={{ base: 4, md: 10 }}>
      <VStack spacing={1} textAlign="center">
        <Text fontFamily="heading" fontStyle="italic" fontSize={{ base: '2xl', md: '4xl' }} fontWeight="500" color="text-primary">
          Tomba diambu
        </Text>
        <Text fontSize="sm" color="text-muted">Chercher dans le Kikongo Language Cluster</Text>
      </VStack>

      <VStack spacing={4} w="full" align="center">
        <ChakraSelect placeholder="Sâla Mbembu" onChange={handleLanguageChange} value={selectedLanguage}
          maxW="sm" w="full" bg="bg-surface" borderColor="border-default">
          {languages.map((l) => <option key={l.code} value={l.code}>{l.code}</option>)}
        </ChakraSelect>

        <SearchBar onSearch={handleSearch} />

        {total > 0 && (
          <Badge colorScheme={query ? 'blue' : 'gray'} variant="subtle" px={3} py={1} borderRadius="full" fontSize="xs">
            {query ? `${total} entrée${total === 1 ? '' : 's'} trouvée${total === 1 ? '' : 's'}` : `${total} entrées au total`}
            {selectedLanguage && ` · ${shown.length} avec ${selectedLanguage} (page chargée)`}
          </Badge>
        )}
        {error && <Text color="red.400" fontSize="sm">{error}</Text>}

        <Box w="full" display="flex" justifyContent="center">
          <EntrySearchResult
            entries={shown} query={query} total={total} loading={loading}
            hasMore={page < pages} onMore={handleMore} onSelect={setSelectedEntry}
          />
        </Box>
      </VStack>
    </VStack>
  );
};

export default EntryHomePage;
