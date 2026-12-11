import { useEffect, useState } from 'react';
import {
  Box, Container, VStack, Heading, Text, Spinner, SimpleGrid, Stat, StatLabel, StatNumber, StatHelpText,
  Card, CardBody, Badge, Progress, HStack, Button, Table, Thead, Tbody, Tr, Th, Td, useToast,
} from '@chakra-ui/react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { useEntryStore } from '../store/entries';

const fmt = (n) => new Intl.NumberFormat('fr-FR').format(n || 0);

export function Counter({ label, value, help }) {
  return (
    <Card variant="outline" bg="bg-surface" borderColor="border-default">
      <CardBody>
        <Stat>
          <StatLabel>{label}</StatLabel>
          <StatNumber color="blue.400">{fmt(value)}</StatNumber>
          <StatHelpText>{help}</StatHelpText>
        </Stat>
      </CardBody>
    </Card>
  );
}

const EntryStatisticsPage = () => {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const toast = useToast();
  const navigate = useNavigate();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const fetchStatistics = useEntryStore((s) => s.fetchStatistics);

  useEffect(() => {
    if (!isAuthenticated) { navigate('/login'); return; }
    let alive = true;
    fetchStatistics().then((r) => {
      if (!alive) return;
      if (r.success) setStats(r.data);
      else toast({ title: 'Erreur', description: `Statistiques indisponibles : ${r.message}`, status: 'error', duration: 5000, isClosable: true });
      setLoading(false);
    });
    return () => { alive = false; };
  }, [isAuthenticated, navigate, toast, fetchStatistics]);

  if (loading) return <Container maxW="container.xl" py={8}><VStack><Spinner size="xl" color="blue.400" /></VStack></Container>;
  if (!stats) return <Container maxW="container.xl" py={8}><Text>Aucune statistique disponible.</Text></Container>;

  const byLanguage = stats.byLanguage || [];
  const max = Math.max(1, ...byLanguage.map((l) => l.senses));

  return (
    <Container maxW="container.lg" py={8}>
      <VStack spacing={8} align="stretch">
        <Box>
          <Heading size="xl" mb={2} bgGradient="linear(to-r, cyan.400, blue.500)" bgClip="text">Statistiques du dictionnaire</Heading>
          <Text color="text-muted">Entrées, sens et exemples sont trois compteurs distincts.</Text>
        </Box>

        <SimpleGrid columns={{ base: 1, md: 3 }} spacing={6}>
          <Counter label="Entrées" value={stats.entries} help="Mots-vedettes (homographes comptés à part)" />
          <Counter label="Sens" value={stats.senses} help="Sens numérotés, toutes entrées" />
          <Counter label="Exemples" value={stats.sensesWithExample} help="Sens qui ont au moins un exemple" />
        </SimpleGrid>

        <Box>
          <Heading size="md" mb={1}>Sens par langue</Heading>
          <Text fontSize="sm" color="text-muted" mb={3}>Un sens à plusieurs codes est compté une fois pour chaque code.</Text>
          <Box bg="bg-surface" border="1px solid" borderColor="border-default" borderRadius="lg" overflowX="auto">
            <Table size="sm">
              <Thead><Tr><Th>Code</Th><Th isNumeric>Sens</Th><Th w="55%">Répartition</Th></Tr></Thead>
              <Tbody>
                {byLanguage.map((l) => (
                  <Tr key={l.languageCode}>
                    <Td><Badge colorScheme="purple">{l.languageCode}</Badge></Td>
                    <Td isNumeric>{fmt(l.senses)}</Td>
                    <Td><Progress value={(l.senses / max) * 100} size="sm" borderRadius="full" colorScheme="blue" /></Td>
                  </Tr>
                ))}
              </Tbody>
            </Table>
          </Box>
        </Box>

        <HStack>
          <Button variant="outline" size="sm" onClick={() => navigate('/legacy/statistics')}>
            Statistiques détaillées (ancien modèle, mots à plat)
          </Button>
        </HStack>
      </VStack>
    </Container>
  );
};

export default EntryStatisticsPage;
