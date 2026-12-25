import React from 'react';
import {  } from 'react-native';
import { Text } from '../components/Text';
import AboutGame from '../components/AboutGame';
import { Btn, Card, Header, Screen } from '../components/ui';
import { useApp } from '../state';
import { C } from '../theme';

const RULES: { title: string; lines: string[] }[] = [
  { title: 'Scoring', lines: [
    'Every letter has a number from 1 to 26. The numbers change in every round.',
    'Your points are the sum of the numbers of all letters in your word. A repeated letter counts every time.',
  ] },
  { title: 'Words', lines: [
    'Your word must contain the spun letter and be a real English word from our dictionary.',
    'Each level has its own length limits: Junior 2-5, School 3-8, College 4-14, PhD 5 or more letters.',
    'You can send one word per round. A rejected word is not used up: read the message and try again before time ends. A valid word is final.',
    'You cannot use the same word twice in one match.',
  ] },
  { title: 'Same word, same round', lines: [
    'If two players type the same word, both of them score. There is no penalty for matching.',
  ] },
  { title: 'Ties', lines: [
    'Players with equal totals share the same rank. For example, two players on 120 points are both 2nd, and the next player is 4th.',
  ] },
  { title: 'Time and disconnects', lines: [
    'When time ends, the word you have typed is sent for you automatically. It is marked "auto-submitted" in the results.',
    'If your phone loses connection, your typed word is sent in the same way. When you come back online you return to the same room.',
    'If you leave a running game, you lose your place in that match.',
  ] },
  { title: 'Rooms and host', lines: [
    'The player who creates a room is the host. If the host leaves or disconnects, the host role passes to another player.',
    'A room can have a room code. The share link never contains the code, so tell friends the code yourself.',
    'After a match the room can play again with a rematch. Scores start from zero.',
  ] },
  { title: 'Fair play', lines: [
    'Be kind. You can report a player for an offensive name, cheating or harassment.',
  ] },
];

export default function RulesScreen() {
  const { back } = useApp();
  return (
    <Screen scroll>
      <Header title="Rules" onBack={back} />
      <AboutGame />
      {RULES.map(sec => (
        <Card key={sec.title} style={{ marginBottom: 10 }}>
          <Text style={{ color: C.gold, fontSize: 17, fontWeight: '900', marginBottom: 6 }}>{sec.title}</Text>
          {sec.lines.map(l => <Text key={l} style={{ color: C.text, fontSize: 15, lineHeight: 22, marginBottom: 6 }}>{l}</Text>)}
        </Card>
      ))}
      <Btn label="Back" variant="ghost" onPress={back} style={{ marginTop: 6 }} />
    </Screen>
  );
}
