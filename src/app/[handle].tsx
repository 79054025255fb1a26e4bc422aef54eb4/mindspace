import { Redirect, router, useLocalSearchParams } from 'expo-router';
import React from 'react';
import { BrainViewer } from '../components/BrainViewer';
import { people } from '../data/mock';

/**
 * A brain opened from a link: mindspace://@pseudo (or /@pseudo on the web). Unknown pseudo or
 * no "@": back to the app.
 */
export default function BrainLink() {
  const { handle } = useLocalSearchParams<{ handle: string }>();
  const name = handle?.startsWith('@') ? handle.slice(1).toLowerCase() : null;
  const person = name ? (people.find((p) => p.name.toLowerCase() === name) ?? null) : null;
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));
  if (!person) return <Redirect href="/" />;
  return <BrainViewer person={person} onClose={close} />;
}
