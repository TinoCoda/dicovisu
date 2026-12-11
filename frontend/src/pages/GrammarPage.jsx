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
    sense: 'Un fait passé, fini, lié à des événements du passé : « il a construit », « il s’est rasé hier ». Il s’emploie autrement que le passé composé français : il reste toujours rattaché au passé.',
    bentley: 'Past Perfect (Yasumbidi : « j’avais acheté »)',
  },
  {
    name: 'Passé narratif', form: 'sujet + a + verbe : na tunga, wa tunga, ka tunga ; nayisa, wayisa',
    sense: 'Sert à raconter des actions qui se succèdent dans le passé : « il construisit, puis couvrit le toit… ». Le a vient du sujet : ka = ka + a, les deux a se fondent en un seul. Le verbe reste nu, sans -idi. En français on hésite entre l’imparfait (« je faisais ça, et après… ») et le passé simple.',
    bentley: 'Past Indefinite et Narrative tense (Yayiza, Wayiza)',
  },
  {
    name: 'Plus-que-parfait', form: 'sujet + a + ba + (ku) + verbe : naba tunga, kaba tunga, baba tunga',
    sense: 'Du passé dans le passé. C’est un temps composé du narratif : le narratif sert d’auxiliaire (ba, « être ») et le verbe suit. Le ku peut rester, tomber ou se souder au verbe. L’action qui vient ensuite est dite avec un temps neutre, proche du présent, qui marque le contraste avec ce qui se passait avant. À ne pas confondre avec wa tungidi (passé composé).',
    bentley: 'pas de forme équivalente trouvée (son Past Perfect est Yayijidi)',
  },
  {
    name: 'Imparfait', form: 'sujet + a + ba + verbe + -anga : na ba zingilanga',
    sense: 'Pour les habitudes ou les situations qui se répètent dans le passé : « je restais », « j’avais l’habitude de rester ». Même début que le plus-que-parfait (sujet + a + ba), mais le verbe prend -anga.',
    bentley: 'Past Indefinite Continuous (Yayizanga : « je venais »)',
  },
];

// ✓ = form given or confirmed by the dictionary author; ~ = deduced from the rule, to be confirmed.
const CONJ = [
  { p: 'je', narr: ['na tunga', '~'], pqp: ['naba (ku)tunga', '✓'], imp: ['naba tunganga', '✓'], pc: ['na tungidi', '✓'] },
  { p: 'tu', narr: ['wa tunga', '✓'], pqp: ['waba (ku)tunga', '✓'], imp: ['waba tunganga', '✓'], pc: ['wa tungidi', '✓'] },
  { p: 'il, elle', narr: ['ka tunga / wa tunga', '✓'], pqp: ['kaba (ku)tunga', '✓'], imp: ['kaba tunganga', '✓'], pc: ['wa tungidi', '✓'] },
  { p: 'nous', narr: ['ta tunga', '✓'], pqp: ['taba (ku)tunga', '✓'], imp: ['taba tunganga', '~'], pc: ['tua tungidi', '✓'] },
  { p: 'vous', narr: ['la tunga', '✓'], pqp: ['laba (ku)tunga', '~'], imp: ['laba tunganga', '~'], pc: ['lua tungidi', '✓'] },
  { p: 'ils, elles', narr: ['ba tunga', '~'], pqp: ['baba (ku)tunga', '✓'], imp: ['baba tunganga', '✓'], pc: ['ba tungidi', '✓'] },
];

const SAME_EVENT = [
  ['Passé composé', 'wa tungidi', 'il a construit'],
  ['Passé narratif', 'ka tunga (puis…)', 'il construisit, puis…'],
  ['Plus-que-parfait', 'kaba (ku)tunga', 'il avait construit (avant)'],
  ['Imparfait', 'kaba tunganga', 'il construisait (d’habitude)'],
  ['Parfait', 'tungidi', 'il vient de construire (c’est fait)'],
];

const GLOSSARY = [
  ['Infinitif', 'la forme du verbe qui sert de titre dans le dictionnaire.'],
  ['Parfait', 'action terminée dont on regarde le résultat présent.'],
  ['Passé composé', 'un fait passé et fini, rattaché à des événements du passé (en H131 il ne se comporte pas comme le passé composé français).'],
  ['Passé narratif', 'le passé du récit : des faits terminés qui se suivent, avec le a du sujet.'],
  ['Plus-que-parfait', 'du passé dans le passé : un temps composé du narratif (sujet + a + ba + verbe).'],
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
          <Heading size="sm" mb={2}>Un verbe à toutes les personnes : tunga (construire)</Heading>
          <Text fontSize="sm" color="text-muted" mb={3}>
            ✓ forme donnée ou confirmée par l’auteur du dictionnaire · ~ forme déduite de la règle, à confirmer par un locuteur. Le plus-que-parfait et l’imparfait ont le même début (sujet + a + ba) ; le verbe prend -anga à l’imparfait.
          </Text>
          <TableContainer>
            <Table size="sm" variant="simple">
              <Thead>
                <Tr><Th>Personne</Th><Th>Passé composé</Th><Th>Passé narratif</Th><Th>Plus-que-parfait</Th><Th>Imparfait</Th></Tr>
              </Thead>
              <Tbody>
                {CONJ.map((r) => (
                  <Tr key={r.p}>
                    <Td fontWeight="600">{r.p}</Td>
                    {[r.pc, r.narr, r.pqp, r.imp].map(([form, mark], i) => (
                      <Td key={i} fontStyle="italic" whiteSpace="normal">{form} <Badge ml={1} colorScheme={mark === '✓' ? 'green' : 'gray'}>{mark}</Badge></Td>
                    ))}
                  </Tr>
                ))}
              </Tbody>
            </Table>
          </TableContainer>
        </Box>

        <Box bg="bg-surface" border="1px solid" borderColor="border-default" borderRadius="lg" p={5}>
          <Heading size="sm" mb={2}>Le même fait, cinq façons de le dire (il / elle)</Heading>
          <TableContainer>
            <Table size="sm" variant="simple">
              <Thead><Tr><Th>Temps</Th><Th>Forme</Th><Th>En français</Th></Tr></Thead>
              <Tbody>
                {SAME_EVENT.map(([t, f, fr]) => (
                  <Tr key={t}><Td fontWeight="600">{t}</Td><Td fontStyle="italic">{f}</Td><Td>{fr}</Td></Tr>
                ))}
              </Tbody>
            </Table>
          </TableContainer>
        </Box>

        <Box bg="bg-surface" border="1px solid" borderColor="border-default" borderRadius="lg" p={5}>
          <Heading size="sm" mb={2}>Les personnes</Heading>
          <List spacing={1}>
            <ListItem><b>na</b> = je &nbsp;·&nbsp; <b>wa</b> = tu &nbsp;·&nbsp; <b>ka</b> ou <b>wa</b> = il, elle &nbsp;·&nbsp; <b>ta</b> = nous &nbsp;·&nbsp; <b>la</b> = vous &nbsp;·&nbsp; <b>ba</b> = ils</ListItem>
            <ListItem>Dans le passé narratif, le sujet se fond avec le a du temps : tu + a = <i>ta</i> (nous), lu + a = <i>la</i> (vous). Au passé composé, il n’y a pas de a : on écrit <i>tua tungidi</i> et <i>lua tungidi</i>. On trouve aussi <i>tuaba</i> et <i>luaba</i> pour nous et vous au plus-que-parfait.</ListItem>
            <ListItem>Le dictionnaire cite souvent la forme en <i>wa</i> (« il/elle a… ») : c’est la même forme que pour tu, à une autre personne. En ibinda (H16d), « je » se dit <i>ya</i> (<i>yaba</i>) à la place de <i>na</i> (<i>naba</i>).</ListItem>
          </List>
        </Box>

        <Box bg="bg-surface" border="1px solid" borderColor="border-default" borderRadius="lg" p={5}>
          <Heading size="sm" mb={2}>Mots utilisés ici</Heading>
          <List spacing={1}>
            {GLOSSARY.map(([w, d]) => (<ListItem key={w}><Badge mr={2}>{w}</Badge>{d}</ListItem>))}
          </List>
        </Box>

        <Text fontSize="sm" color="text-muted">
          Cette page est en cours de rédaction (le futur, la négation et les formes marquées ~ restent à confirmer). Les équivalents de Bentley (1887) décrivent le kikongo de San Salvador : ils servent de comparaison
          et peuvent différer du H131. Les liens entre un verbe et ses formes passées, dans les fiches, portent les mêmes noms.
        </Text>
        <Button alignSelf="center" variant="outline" onClick={() => navigate('/')}>Retour à la recherche</Button>
      </VStack>
    </Container>
  );
}
