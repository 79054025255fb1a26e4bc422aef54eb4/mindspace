import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { ME, useSocial } from '../social';
import { Palette, label, radius } from '../theme';
import { useStyles, useTheme } from '../ThemeContext';
import { Person } from '../types';
import { tap } from './Glass';
import { DragSheet, SheetTop } from './Sheet';

/** Bottom sheet with every comment of a brain and a field to write one (when allowed). */
export function CommentsSheet({ person, onClose }: { person: Person | null; onClose: () => void }) {
  const { colors } = useTheme();
  const styles = useStyles(makeStyles);
  const social = useSocial();
  const [text, setText] = useState('');
  if (!person) return null;
  const comments = social.commentsOf(person);
  // No follow system yet: "followers only" means I can read but not write.
  const canWrite = person.commentSetting === 'public';

  const send = () => {
    const t = text.trim();
    if (!t) return;
    social.addComment(person.id, t);
    setText('');
    tap('light');
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Fermer" />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.sheetWrap}
        pointerEvents="box-none"
      >
        <DragSheet onClose={onClose} style={styles.sheet}>
          <SheetTop>
            <View style={styles.grip} />
            <Text style={styles.title}>Commentaires</Text>
          </SheetTop>
          <FlatList
            data={comments}
            keyExtractor={(c) => c.id}
            style={styles.list}
            contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 12, gap: 14 }}
            ListEmptyComponent={
              <Text style={styles.empty}>
                {person.commentSetting === 'off' ? 'Commentaires désactivés' : 'Aucun commentaire'}
              </Text>
            }
            renderItem={({ item }) => (
              <View style={styles.row}>
                <View style={styles.avatar}>
                  <Text style={styles.initial}>{item.author[0].toUpperCase()}</Text>
                </View>
                <Text style={styles.comment}>
                  <Text style={styles.bold}>{item.author === ME ? 'toi' : item.author} </Text>
                  {item.text}
                </Text>
              </View>
            )}
          />
          {canWrite ? (
            <View style={styles.inputRow}>
              <TextInput
                value={text}
                onChangeText={setText}
                placeholder="Ajouter un commentaire…"
                placeholderTextColor={colors.muted}
                style={styles.input}
                returnKeyType="send"
                onSubmitEditing={send}
                maxLength={500}
              />
              <Pressable
                onPress={send}
                disabled={!text.trim()}
                accessibilityLabel="Publier le commentaire"
                hitSlop={8}
              >
                <Ionicons
                  name="arrow-up-circle"
                  size={34}
                  color={text.trim() ? colors.ink : colors.line}
                />
              </Pressable>
            </View>
          ) : (
            <Text style={[label, styles.locked]}>
              {person.commentSetting === 'off'
                ? 'Commentaires désactivés'
                : 'Seuls ses abonnés peuvent commenter'}
            </Text>
          )}
        </DragSheet>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    backdrop: { ...StyleSheet.absoluteFill, backgroundColor: c.overlay },
    sheetWrap: { flex: 1, justifyContent: 'flex-end' },
    sheet: {
      backgroundColor: c.surface,
      borderTopLeftRadius: radius.xl,
      borderTopRightRadius: radius.xl,
      paddingTop: 10,
      paddingBottom: 30,
      maxHeight: '75%',
      minHeight: '45%',
    },
    grip: {
      width: 36,
      height: 5,
      borderRadius: 3,
      backgroundColor: c.line,
      alignSelf: 'center',
    },
    title: {
      fontSize: 15,
      fontWeight: '700',
      color: c.ink,
      textAlign: 'center',
      marginVertical: 12,
    },
    list: { flexGrow: 0 },
    row: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
    avatar: {
      width: 30,
      height: 30,
      borderRadius: 15,
      backgroundColor: c.feed,
      alignItems: 'center',
      justifyContent: 'center',
    },
    initial: { fontSize: 12, fontWeight: '700', color: c.ink },
    comment: { flex: 1, fontSize: 14, lineHeight: 19, color: c.ink, paddingTop: 5 },
    bold: { fontWeight: '700' },
    empty: { fontSize: 14, color: c.muted, textAlign: 'center', marginTop: 24 },
    inputRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginHorizontal: 14,
      marginTop: 6,
      paddingLeft: 16,
      paddingRight: 4,
      paddingVertical: 4,
      borderRadius: 999,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
    },
    input: { flex: 1, fontSize: 15, color: c.ink, paddingVertical: 8 },
    locked: { textAlign: 'center', marginTop: 10 },
  });
