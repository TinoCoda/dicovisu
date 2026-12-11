import {
  Container, VStack, Heading, Text, Box, Table, Thead, Tbody, Tr, Th, Td, TableContainer, Badge, List, ListItem, Button,
} from '@chakra-ui/react';
import { useNavigate } from 'react-router-dom';

// Static grammar notes. The wording follows the dictionary author's explanations, checked against Bentley (1887, San Salvador
// Kikongo): his equivalents are given for comparison only and may differ from H131.
const TENSES = [
  { name: 'Infinitif', form: 'tunga(ku)', sense: 'Le verbe sans temps ni personne : la forme de dictionnaire.', bentley: 'simple verb' },
  {
    name: 'Présent et futur', form: 'mu + verbe',
    sense: 'Le présent et le futur se ressemblent : c’est le ton qui fait la différence. mu à ton haut = présent ; mu à ton bas = futur. L’orthographe de Dicovisu ne note pas les tons : la différence ne se voit pas à l’écrit.',
    bentley: 'Present Indefinite et Future (à comparer)',
  },
  {
    name: 'Présent progressif', form: 'mutu wu mu khuama (forme courte) ; mutu wudi ku mu khuama (forme pleine, emphatique)',
    sense: 'Pour dire que l’action est en train de se faire. La forme pleine est (sujet) + di + ku + mu + verbe ; on supprime souvent di et ku et on garde seulement mu : c’est toujours le présent progressif. Exemple : « la tête est en train de me déranger », c’est-à-dire « j’ai mal à la tête ».',
    bentley: 'Present Indefinite Continuous (Nkwizanga : « je viens »)',
  },
  {
    name: 'Parfait', form: 'tungidi',
    sense: 'L’action est finie et le résultat est là maintenant : « je viens de finir de construire ». Les locuteurs le ressentent souvent comme un présent ou un passé récent.',
    bentley: 'Present Perfect (Ngijidi : « je suis venu »)',
  },
  {
    name: 'Passé composé', form: 'na tungidi (je), wa tungidi (tu, il, elle)',
    sense: 'Un fait passé, fini, lié à des événements du passé : « il a construit », « il s’est rasé hier ». Il s’emploie autrement qu’en français, toujours rattaché au passé. (Bentley l’appelle Past Perfect : Yasumbidi, « j’avais acheté ».)',
    bentley: 'Past Perfect (Yasumbidi : « j’avais acheté »)',
  },
  {
    name: 'Prétérit (passé narratif)', form: 'nayisa (je), wayisa (tu, il, elle), wa tunga',
    sense: 'Sert à raconter des actions qui se succèdent dans le passé : « il construisit, puis couvrit le toit… ». Le verbe reste nu, sans -idi.',
    bentley: 'Past Indefinite et Narrative tense (Yayiza, Wayiza)',
  },
  {
    name: 'Imparfait', form: 'na ba zingilanga',
    sense: 'Pour les habitudes ou les situations qui se répètent dans le passé : « je restais », « j’avais l’habitude de rester ». Construction : sujet + a + ba (être) + verbe + -anga.',
    bentley: 'Past Indefinite Continuous (Yayizanga : « je venais »)',
  },
];

const GLOSSARY = [
  ['Infinitif', 'la forme du verbe qui sert de titre dans le dictionnaire.'],
  ['Parfait', 'action terminée dont on regarde le résultat présent.'],
  ['Passé composé', 'un fait passé et fini, rattaché à des événements du passé (en H131 il ne se comporte pas comme le passé composé français).'],
  ['Prétérit', 'le passé du récit : des faits terminés qui se suivent.'],
  ['Imparfait', 'le passé qui dure ou qui se répète : habitudes, états.'],
];

export default function GrammarPage() {
  const navigate = useNavigate();
  return (
    <Container maxW="container.lg" py={8}>
      <VStack spacing={6} align="stretch">
        <Box textAlign="center">
          <Heading fontFamily="heading" fontStyle="italic" fontWeight="500">Coin grammaire</Heading>
          <Text color="text-muted" mt={1}>Les temps du verbe, avec des exemples en H131</Text>
        </Box>

        <TableContainer bg="bg-surface" border="1px solid" borderColor="border-default" borderRadius="lg">
          <Table size="sm" variant="simple">
            <Thead>
              <Tr><Th>Temps</Th><Th>Forme</Th><Th>Ce que ça dit</Th><Th>Chez Bentley</Th></Tr>
            </Thead>
            <Tbody>
              {TENSES.map((t) => (
                <Tr key={t.name}>
                  <Td fontWeight="600" whiteSpace="normal">{t.name}</Td>
                  <Td fontStyle="italic" whiteSpace="normal">{t.form}</Td>
                  <Td whiteSpace="normal">{t.sense}</Td>
                  <Td color="text-muted" whiteSpace="normal">{t.bentley}</Td>
                </Tr>
              ))}
            </Tbody>
          </Table>
        </TableContainer>

        <Box bg="bg-surface" border="1px solid" borderColor="border-default" borderRadius="lg" p={5}>
          <Heading size="sm" mb={2}>Présent ou futur ? Un seul verbe, deux sens</Heading>
          <Text fontSize="sm" color="text-muted" mb={3}>
            Ces deux phrases ne se distinguent que par le ton de mu. Exceptionnellement, le ton est écrit ici (accent aigu : ton haut ; accent grave : ton bas). Partout ailleurs, Dicovisu n’écrit pas les tons : la suite « ni mu kuisa » s’écrit pareil et le contexte aide à comprendre.
          </Text>
          <VStack align="stretch" spacing={3}>
            <Box borderLeft="3px solid" borderColor="orange.300" pl={3}>
              <Text fontStyle="italic" fontWeight="600">Mbasi ni mù kuisa ku Ngabu (H131).</Text>
              <Text color="text-muted">Demain je viendrai au Gabon. <Badge ml={1}>futur : mu à ton bas</Badge></Text>
            </Box>
            <Box borderLeft="3px solid" borderColor="orange.300" pl={3}>
              <Text fontStyle="italic" fontWeight="600">Ni mú kuisa, nakhidi ku nzila (H131).</Text>
              <Text color="text-muted">J’arrive, je suis encore en chemin. <Badge ml={1}>présent progressif : mu à ton haut</Badge></Text>
            </Box>
          </VStack>
        </Box>

        <Box bg="bg-surface" border="1px solid" borderColor="border-default" borderRadius="lg" p={5}>
          <Heading size="sm" mb={2}>Les personnes</Heading>
          <List spacing={1}>
            <ListItem><b>na</b> = je &nbsp;·&nbsp; <b>wa</b> = tu, il, elle &nbsp;·&nbsp; <b>ba</b> = ils (observé dans le dictionnaire)</ListItem>
            <ListItem>Le dictionnaire cite souvent la forme en <i>wa</i> (« il/elle a… ») : c’est la même forme que <i>na</i>, à une autre personne.</ListItem>
          </List>
        </Box>

        <Box bg="bg-surface" border="1px solid" borderColor="border-default" borderRadius="lg" p={5}>
          <Heading size="sm" mb={2}>Mots utilisés ici</Heading>
          <List spacing={1}>
            {GLOSSARY.map(([w, d]) => (<ListItem key={w}><Badge mr={2}>{w}</Badge>{d}</ListItem>))}
          </List>
        </Box>

        <Text fontSize="sm" color="text-muted">
          Cette page est en cours de rédaction (le futur, la négation et les autres personnes restent à compléter). Les équivalents de Bentley (1887) décrivent le kikongo de San Salvador : ils servent de comparaison
          et peuvent différer du H131. Les liens entre un verbe et ses formes passées, dans les fiches, portent les mêmes noms.
        </Text>
        <Button alignSelf="center" variant="outline" onClick={() => navigate('/')}>Retour à la recherche</Button>
      </VStack>
    </Container>
  );
}
