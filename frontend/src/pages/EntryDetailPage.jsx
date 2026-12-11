import { useEffect, useState } from 'react';
import { VStack, Button, HStack, Container, Box, Spinner, Text, Center } from '@chakra-ui/react';
import { useNavigate, useParams } from 'react-router-dom';
import WordTitle from '../components/WordTitle';
import EntryContent from '../components/EntryContent';
import { useEntryStore } from '../store/entries';
import { entryLabel } from '../utils/entryUtils';

function EntryDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { selectedEntry, fetchEntry, fetchEntries } = useEntryStore();
  const [error, setError] = useState('');

  const entry = selectedEntry?._id === id ? selectedEntry : null;

  useEffect(() => {
    let alive = true;
    setError('');
    fetchEntry(id).then((r) => { if (alive && !r.success) setError(r.message); });
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return () => { alive = false; };
  }, [id, fetchEntry]);

  // Related words point to legacy word ids: follow them by spelling instead.
  const handleRelated = async (related) => {
    const r = await fetchEntries({ q: related.word, page: 1, limit: 20 });
    const target = r.success && r.data.find((e) => e.key === related.word.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()) || r.data?.[0];
    if (target) navigate(`/entry/${target._id}`);
    else setError(`« ${related.word} » n’a pas encore d’entrée.`);
  };

  if (!entry) {
    return (
      <Center py={20}>
        {error ? <Text color="red.400">{error}</Text> : <Spinner color="blue.400" thickness="3px" />}
      </Center>
    );
  }

  return (
    <Container maxW="container.md" centerContent py={8}>
      <VStack spacing={6} align="center" w="100%">
        <Box textAlign="center"><WordTitle word={entryLabel(entry)} /></Box>
        {error && <Text color="red.400" fontSize="sm">{error}</Text>}
        <Box w="100%" bg="bg-surface" border="1px solid" borderColor="border-default" borderRadius="lg" p={{ base: 4, md: 6 }}>
          <EntryContent entry={entry} onRelatedClick={handleRelated} />
        </Box>
        <HStack spacing={4} justify="center" pt={4}>
          <Button colorScheme="blue" onClick={() => navigate(`/edit-entry/${entry._id}`)}>Modifier l’entrée</Button>
          <Button variant="outline" onClick={() => navigate('/')}>Retour à la recherche</Button>
        </HStack>
      </VStack>
    </Container>
  );
}

export default EntryDetailPage;
