import React from 'react';
import {
  Text, VStack, HStack, Link, Badge, Box, Icon, Wrap, WrapItem,
  Accordion, AccordionItem, AccordionButton, AccordionPanel, AccordionIcon,
} from '@chakra-ui/react';
import { FaVolumeUp } from 'react-icons/fa';
import { parseExamples, audioSrc } from '../utils/entryUtils';
import { SERVER_API_URL } from '../api/config/serverUrl';

const relationshipLabels = {
  singular: 'Singulier', plural: 'Pluriel', synonym: 'Synonyme', antonym: 'Antonyme',
  variant: 'Variante', derived: 'Dérivé de', see_also: 'Voir aussi', infinitive: 'Infinitif', compound_past: 'Passé composé', preterite: 'Prétérit (passé narratif)', perfect: 'Parfait (présent / passé récent)', imperfect: 'Imparfait (habitude, situation répétée)',
};
const relationshipColors = {
  singular: 'blue', plural: 'blue', synonym: 'green', antonym: 'red',
  variant: 'purple', derived: 'orange', see_also: 'gray', infinitive: 'teal', compound_past: 'cyan', preterite: 'blue', perfect: 'green', imperfect: 'purple',
};

export function LanguageBadges({ codes = [] }) {
  return (
    <Wrap spacing={1}>
      {codes.map((c) => (
        <WrapItem key={c}><Badge colorScheme="purple" variant="subtle">{c}</Badge></WrapItem>
      ))}
    </Wrap>
  );
}

function Examples({ example }) {
  const pairs = parseExamples(example);
  if (!pairs.length) return null;
  return (
    <VStack align="start" spacing={2} w="100%">
      {pairs.map((p, i) => (
        <Box key={i} pl={3} borderLeft="3px solid" borderColor="teal.400">
          <Text fontStyle="italic" fontWeight="600" color="text-primary">{p.original}</Text>
          {p.translation && <Text color="text-muted">{p.translation}</Text>}
        </Box>
      ))}
    </VStack>
  );
}

function MergedFrom({ merged }) {
  if (!merged?.length) return null;
  return (
    <Accordion allowToggle w="100%">
      <AccordionItem border="1px solid" borderColor="border-default" borderRadius="md">
        <AccordionButton>
          <Box flex="1" textAlign="left" fontSize="sm" color="text-muted">
            Fusionné depuis {merged.length} fiche{merged.length > 1 ? 's' : ''}
          </Box>
          <AccordionIcon />
        </AccordionButton>
        <AccordionPanel>
          <VStack align="stretch" spacing={3}>
            {merged.map((m, i) => (
              <Box key={m.legacyWordId || i} fontSize="sm">
                <HStack spacing={2} wrap="wrap">
                  <Text fontWeight="600" color="text-primary">{m.word}</Text>
                  <LanguageBadges codes={m.language} />
                </HStack>
                {m.meaning && <Text color="text-muted">{m.meaning}</Text>}
                {m.description && <Text color="text-muted">{m.description}</Text>}
                {m.example && <Text fontStyle="italic" color="text-muted" whiteSpace="pre-wrap">{m.example}</Text>}
              </Box>
            ))}
          </VStack>
        </AccordionPanel>
      </AccordionItem>
    </Accordion>
  );
}

// One numbered sense, Bentley style: "1. gloss [H131, H16c]".
export function SenseView({ sense, number, onRelatedClick, showNumber = true }) {
  const src = audioSrc(sense.audio, SERVER_API_URL);
  return (
    <VStack align="start" spacing={3} w="100%" data-testid="sense">
      <HStack align="baseline" spacing={2} wrap="wrap">
        {showNumber && <Text fontFamily="heading" fontWeight="700" fontSize="lg" color="blue.400">{number}.</Text>}
        <Text fontWeight="600" fontSize="lg" color="text-primary">{sense.meaning}</Text>
        <LanguageBadges codes={sense.language} />
      </HStack>

      {sense.translations?.length > 0 && (
        <Text fontStyle="italic" color="text-muted" fontSize="sm">{sense.translations.join(', ')}</Text>
      )}

      {(sense.tonalForm || sense.note) && (
        <Box w="100%" p={2} bg="bg-surface-raised" borderRadius="md">
          {sense.tonalForm && (
            <Text fontSize="sm" color="text-primary">
              <Box as="span" color="text-muted">Ton : </Box>
              <Box as="span" fontWeight="600">{sense.tonalForm}</Box>
            </Text>
          )}
          {sense.note && <Text fontSize="sm" color="text-muted" whiteSpace="pre-wrap">{sense.note}</Text>}
        </Box>
      )}

      {sense.description && <Text color="text-primary" whiteSpace="pre-wrap">{sense.description}</Text>}

      <Examples example={sense.example} />

      {src && (
        <HStack w="100%" spacing={2}>
          <Icon as={FaVolumeUp} color="teal.400" />
          <audio src={src} controls style={{ width: '100%', height: '36px' }} />
        </HStack>
      )}

      {sense.relatedWords?.length > 0 && (
        <Wrap spacing={2} align="center">
          {sense.relatedWords.map((r, i) => (
            <WrapItem key={i}>
              <HStack spacing={1}>
                <Badge colorScheme={relationshipColors[r.relationshipType] || 'gray'}>
                  {relationshipLabels[r.relationshipType] || r.relationshipType}
                </Badge>
                <Link color="blue.400" fontWeight="bold" onClick={() => onRelatedClick && onRelatedClick(r)}>
                  {r.word}
                </Link>
              </HStack>
            </WrapItem>
          ))}
        </Wrap>
      )}

      <MergedFrom merged={sense.merged} />
    </VStack>
  );
}

function EntryContent({ entry, onRelatedClick }) {
  const senses = entry.senses || [];
  const hasTone = senses.some((s) => s.tonalForm);
  return (
    <VStack spacing={5} align="start" w="100%">
      {entry.toReview && <Badge colorScheme="orange" fontSize="sm">À regarder</Badge>}
      {entry.variants?.length > 0 && (
        <Text fontSize="sm" color="text-muted">Variantes : {entry.variants.join(', ')}</Text>
      )}
      {entry.note && <Text fontSize="sm" color="text-muted" whiteSpace="pre-wrap">{entry.note}</Text>}
      {senses.length === 0 && <Text color="text-muted">Cette entrée n’a pas encore de sens.</Text>}
      {senses.map((s, i) => (
        <React.Fragment key={s._id || i}>
          {i > 0 && <Box w="100%" borderTop="1px solid" borderColor="border-default" />}
          <SenseView sense={s} number={i + 1} onRelatedClick={onRelatedClick} />
        </React.Fragment>
      ))}
      {hasTone && (
        <Text fontSize="xs" color="text-muted">
          Ton : une voyelle longue se prononce montante puis descendante.
        </Text>
      )}
    </VStack>
  );
}

export default EntryContent;
