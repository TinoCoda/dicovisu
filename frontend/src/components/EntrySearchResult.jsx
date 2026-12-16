import { Box, List, ListItem, Text, HStack, VStack, Badge, Button } from '@chakra-ui/react';
import { useNavigate } from 'react-router-dom';
import { entryLabels, matchedVariant } from '../utils/entryUtils';
import { LanguageBadges } from './EntryContent';

// One row per entry: headword ("meno (2)" for homographs) and the short list of its senses.
function EntryRow({ entry, label, query, onSelect }) {
  const navigate = useNavigate();
  const open = () => { onSelect?.(entry); navigate(`/entry/${entry._id}`); };
  const senses = entry.senses || [];
  const variant = matchedVariant(entry, query);
  return (
    <ListItem
      borderBottom="1px solid" borderColor="border-default"
      _hover={{ bg: 'bg-surface-raised', cursor: 'pointer' }}
      onClick={open} transition="background 0.15s"
      role="link" tabIndex={0}
      onKeyDown={(e) => { if (e.key === 'Enter') open(); }}
    >
      <HStack spacing={0} align="stretch">
        <Box flex="0 0 35%" px={3} py={2} borderRight="1px solid" borderColor="border-default">
          <HStack spacing={2} wrap="wrap">
            <Text fontFamily="heading" fontSize="sm" fontWeight="600" color="blue.400">{label}</Text>
            {variant && <Badge colorScheme="purple" fontSize="2xs" data-testid="variant-badge">« {variant} » : voir {label}</Badge>}
            {entry.toReview && <Badge colorScheme="orange" fontSize="2xs">à regarder</Badge>}
          </HStack>
        </Box>
        <VStack flex="1" align="stretch" spacing={1} px={3} py={2}>
          {senses.map((s, i) => (
            <HStack key={s._id || i} spacing={2} align="baseline" wrap="wrap">
              {senses.length > 1 && <Text fontSize="xs" color="text-muted">{i + 1}.</Text>}
              <Text fontSize="sm" color="text-muted">
                {s.translations?.length ? s.translations.join(', ') : s.meaning}
              </Text>
              <LanguageBadges codes={s.language} />
            </HStack>
          ))}
        </VStack>
      </HStack>
    </ListItem>
  );
}

const EntrySearchResult = ({ entries = [], query = '', total = 0, hasMore = false, loading = false, onMore, onSelect }) => {
  if (!entries.length) {
    if (!query) return null;
    return (
      <Box mt={2} w="full" bg="bg-surface" boxShadow="md" borderRadius="lg" p={5}
        border="1px solid" borderColor="border-default" maxW={{ base: '500px', md: '800px' }} textAlign="center">
        <Text fontSize="md" fontWeight="semibold" color="text-primary">Aucun résultat pour « {query} »</Text>
        <Text fontSize="sm" color="text-muted" mt={1}>Essayez une autre graphie ou un fragment plus court.</Text>
      </Box>
    );
  }
  const labels = entryLabels(entries);
  return (
    <Box mt={2} w="full" bg="bg-surface" boxShadow="md" borderRadius="lg"
      border="1px solid" borderColor="border-default"
      maxH="520px" maxW={{ base: '500px', md: '800px' }} overflowY="auto">
      <HStack spacing={0} bg="bg-surface-raised" borderBottom="2px solid" borderColor="border-default" position="sticky" top={0} zIndex={1}>
        <Box flex="0 0 35%" px={3} py={2} borderRight="1px solid" borderColor="border-default">
          <Text fontSize="xs" fontWeight="bold" color="text-muted" textTransform="uppercase" letterSpacing="wide">Entrée</Text>
        </Box>
        <Box flex="1" px={3} py={2}>
          <Text fontSize="xs" fontWeight="bold" color="text-muted" textTransform="uppercase" letterSpacing="wide">Sens</Text>
        </Box>
      </HStack>
      <List spacing={0}>
        {entries.map((e, i) => <EntryRow key={e._id} entry={e} label={labels[i]} query={query} onSelect={onSelect} />)}
      </List>
      {hasMore && (
        <Box p={3} textAlign="center">
          <Button size="sm" variant="outline" onClick={onMore} isLoading={loading}>
            Plus de résultats ({entries.length} / {total})
          </Button>
        </Box>
      )}
    </Box>
  );
};

export default EntrySearchResult;
