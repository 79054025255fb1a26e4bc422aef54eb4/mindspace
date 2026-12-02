import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useContext, useEffect, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  Share,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { BrainView } from '../components/BrainView';
import { Glass, GlassButton, GlassIcon, PrimaryButton, tap } from '../components/Glass';
import { ImageEditor } from '../components/ImageEditor';
import { Slider } from '../components/Slider';
import { recenterCamera, resetCamera, useCamera } from '../camera';
import { cameraFor, clampOnWall, EYE, lookHit, wallHit } from '../scene';
import { PagerShield } from '../components/PagerShield';
import { PagerContext, uid, useBrain } from '../store';
import { Palette, accent, label } from '../theme';
import { useStyles } from '../ThemeContext';
import { FULL_CROP, Item, placeName, roomDims, roomSizes } from '../types';
import { townOf } from '../place';
import { Baker } from '../components/Baker';
import { ImageTray } from '../components/ImageTray';
import { PlacePicker } from '../components/PlacePicker';
import { makeWallCopy } from '../images';
import { layerInfo } from '../layers';
import { Picked } from '../photos';

const BRAIN_PAGE = 2;
/** Right screen: your own brain, a white room you stand in and look around 360°. */
export function BrainScreen() {
  const styles = useStyles(makeStyles);
  const { width, height } = useWindowDimensions();
  const { page } = useContext(PagerContext);
  const {
    brain,
    setSize,
    addItem,
    updateItem,
    removeItem,
    moveLayer,
    updateWallUri,
    setBaked,
    setPlace,
    undo,
    redo,
    canUndo,
    canRedo,
  } = useBrain();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ item: Item; isNew: boolean } | null>(null);
  const [panel, setPanel] = useState<'none' | 'size'>('none');
  const [copied, setCopied] = useState(false);
  const cam = useCamera();
  const active = page === BRAIN_PAGE;

  // Places saved before they had a real name ("Lieu choisi"): named again, once.
  const place = brain.place;
  useEffect(() => {
    if (!place || place.label !== 'Lieu choisi') return;
    let alive = true;
    townOf(place).then((town) => {
      if (alive && town) setPlace({ ...place, label: town });
    });
    return () => {
      alive = false;
    };
  }, [place, setPlace]);

  // Every time you enter your brain you "spawn" in it again (no message: removed on request).
  const [visit, setVisit] = useState(0);
  useEffect(() => {
    if (!active) return;
    resetCamera(cam);
    setVisit((n) => n + 1);
  }, [active, cam]);

  const selected = brain.items.find((i) => i.id === selectedId) ?? null;
  const layers = selected ? layerInfo(brain.items, selected.id) : { above: 0, below: 0 };

  // Images imported before wall copies existed: make theirs quietly, one at a time.
  const upgrading = useRef(new Set<string>());
  useEffect(() => {
    const todo = brain.items.find(
      (i) => !i.wallUri && i.uri.startsWith('file:') && !upgrading.current.has(i.id)
    );
    if (!todo) return;
    upgrading.current.add(todo.id);
    makeWallCopy(todo.uri).then((wallUri) => {
      if (wallUri) updateWallUri(todo.id, wallUri);
    });
  }, [brain.items, updateWallUri]);
  const empty = brain.items.length === 0;

  // Adding an image opens the drawer (your photos, or image search); the pick goes to the editor.
  const [tray, setTray] = useState(false);
  const [picking, setPicking] = useState(false);
  const addImage = () => setTray(true);
  const onPicked = (a: Picked) => {
    setTray(false);
    const imgW = a.width || 1000;
    const imgH = a.height || 1000;
    // New images go where you are looking: a wall, the floor or the ceiling.
    const camNow = cameraFor(
      { yaw: cam.yaw.value, pitch: cam.pitch.value, dolly: cam.dolly.value },
      { x: 0, y: 0 },
      brain
    );
    const hit = lookHit(brain, camNow) ?? { ...wallHit(brain, cam.yaw.value), v: EYE };
    setEditing({
      isNew: true,
      item: clampOnWall(brain, {
        id: uid(),
        uri: a.uri,
        wallUri: a.wallUri,
        imgW,
        imgH,
        credit: a.credit,
        crop: FULL_CROP,
        wall: hit.wall,
        u: hit.u,
        v: hit.v,
        size: 1.3,
      }),
    });
  };

  const share = async () => {
    const message = 'Viens dans mon cerveau → https://mindspace.app/@moi';
    if (Platform.OS === 'web') {
      try {
        await navigator.clipboard?.writeText(message);
      } catch {}
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } else Share.share({ message });
  };

  return (
    <View style={styles.screen}>
      <BrainView
        key={visit}
        brain={brain}
        width={width}
        height={height}
        mode="edit"
        live={active}
        spawn
        camera={cam}
        selectedId={selectedId}
        onSelect={(id) => {
          setSelectedId(id);
          setPanel('none');
        }}
        onMoveItem={updateItem}
      />

      <View style={styles.header} pointerEvents="box-none">
        {/* Touch it to choose where your brain is (a point around you, never your position). */}
        <Pressable
          onPress={() => {
            tap('light');
            setPicking(true);
          }}
          accessibilityRole="button"
          accessibilityLabel="Changer le lieu de mon cerveau"
        >
          <Glass radius={20} style={styles.titleCard}>
            <Text style={styles.title}>Mon cerveau</Text>
            <View style={styles.metaRow}>
              <View style={styles.dot} />
              <Text style={label} numberOfLines={1}>
                {brain.place ? `moi · ${placeName(brain.place)}` : 'Choisir un lieu'}
              </Text>
              <Ionicons name="chevron-forward" size={12} color="#7A7F88" />
            </View>
          </Glass>
        </Pressable>
        <View style={styles.headerRight} pointerEvents="box-none">
          <GlassButton label={copied ? 'Lien copié ✓' : 'Partager'} onPress={share} />
          {(canUndo || canRedo) && (
            <View style={styles.history}>
              <GlassIcon
                ionicon="arrow-undo"
                size={38}
                // No live blur over the moving room (recomputed at every frame).
                blur={false}
                label="Annuler"
                disabled={!canUndo}
                onPress={() => {
                  tap('light');
                  undo();
                }}
              />
              <GlassIcon
                ionicon="arrow-redo"
                size={38}
                blur={false}
                label="Rétablir"
                disabled={!canRedo}
                onPress={() => {
                  tap('light');
                  redo();
                }}
              />
            </View>
          )}
        </View>
      </View>

      <View style={styles.bottom} pointerEvents="box-none">
        {selected ? (
          // A slip of the finger on this panel must never change page.
          <PagerShield style={styles.shield}>
            <Glass style={styles.card}>
              <Text style={[label, { textAlign: 'center' }]}>Image sélectionnée</Text>
              <Text style={styles.hint}>
                Glisse pour déplacer. Coins : taille. Côtés : recadrer.
              </Text>
              <Slider
                label="Taille"
                value={selected.size}
                min={0.3}
                max={roomDims[brain.size].h - 0.2}
                onChange={(s) => updateItem({ ...selected, size: s })}
              />
              <Slider
                label={`Rotation ${Math.round(((selected.angle ?? 0) * 180) / Math.PI)}°`}
                value={((selected.angle ?? 0) * 180) / Math.PI}
                min={-180}
                max={180}
                onChange={(deg) => {
                  // Sticks to straight angles (0°, ±90°, 180°) within 4°.
                  const straight = Math.round(deg / 90) * 90;
                  const d = Math.abs(deg - straight) < 4 ? straight : deg;
                  updateItem({ ...selected, angle: (d * Math.PI) / 180 });
                }}
              />
              {layers.above + layers.below > 0 && (
                // Only shown when the image overlaps another one: one tap = one visible change.
                <View style={styles.row}>
                  <GlassButton
                    icon="arrow-up"
                    label="Devant"
                    disabled={layers.above === 0}
                    onPress={() => {
                      tap('select');
                      moveLayer(selected.id, 'up');
                    }}
                  />
                  <GlassButton
                    icon="arrow-down"
                    label="Derrière"
                    disabled={layers.below === 0}
                    onPress={() => {
                      tap('select');
                      moveLayer(selected.id, 'down');
                    }}
                  />
                </View>
              )}
              <View style={styles.row}>
                <GlassButton
                  label="Retoucher"
                  onPress={() => setEditing({ item: selected, isNew: false })}
                />
                <GlassButton
                  label="Retirer"
                  danger
                  onPress={() => {
                    removeItem(selected.id);
                    setSelectedId(null);
                  }}
                />
                <PrimaryButton label="OK" onPress={() => setSelectedId(null)} />
              </View>
            </Glass>
          </PagerShield>
        ) : empty ? (
          <Glass style={[styles.card, { alignItems: 'center', paddingVertical: 22 }]}>
            <Text style={label}>0 image</Text>
            <Text style={styles.emptyTitle}>Ton cerveau est vide</Text>
            <Text style={styles.emptyText}>Ajoute une image : elle se colle devant toi.</Text>
            <PrimaryButton
              big
              label="Ajouter une image"
              onPress={addImage}
              style={{ marginTop: 14 }}
            />
          </Glass>
        ) : (
          <View style={{ alignItems: 'center', gap: 10, alignSelf: 'stretch' }}>
            {panel === 'size' && (
              <PagerShield>
                <Glass radius={999} style={styles.sizeRow}>
                  {roomSizes.map((s) => (
                    <GlassButton
                      key={s.key}
                      label={s.label}
                      active={brain.size === s.key}
                      onPress={() => setSize(s.key)}
                    />
                  ))}
                </Glass>
              </PagerShield>
            )}
            <View style={styles.row}>
              <PrimaryButton big label="+ Image" onPress={addImage} />
              <GlassButton
                label="Taille"
                active={panel === 'size'}
                onPress={() => setPanel(panel === 'size' ? 'none' : 'size')}
              />
              <GlassButton label="Recentrer" onPress={() => recenterCamera(cam)} />
            </View>
          </View>
        )}
      </View>

      {/* Retouched posters become plain pictures in the background (lighter to draw). */}
      <Baker items={brain.items} onBaked={setBaked} />
      <PlacePicker
        visible={picking}
        current={brain.place}
        onClose={() => setPicking(false)}
        onSave={(p) => {
          setPlace(p);
          setPicking(false);
        }}
      />
      <ImageTray visible={tray} onClose={() => setTray(false)} onPick={onPicked} />

      <ImageEditor
        item={editing?.item ?? null}
        isNew={editing?.isNew}
        onClose={() => setEditing(null)}
        onSave={(it) => {
          if (editing?.isNew) {
            addItem(it);
            tap('medium');
          } else updateItem(it);
          setSelectedId(it.id);
          setEditing(null);
        }}
      />
    </View>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: '#F2F2F0' },
    header: {
      position: 'absolute',
      top: 108,
      left: 16,
      right: 16,
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
    },
    titleCard: { paddingHorizontal: 16, paddingVertical: 10, gap: 3 },
    headerRight: { alignItems: 'flex-end', gap: 10 },
    history: { flexDirection: 'row', gap: 8 },
    title: { fontSize: 19, fontWeight: '700', letterSpacing: -0.5, color: c.ink },
    metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: accent },
    bottom: { position: 'absolute', left: 16, right: 16, bottom: 34, alignItems: 'center' },
    shield: { alignSelf: 'stretch', alignItems: 'center' },
    card: {
      alignSelf: 'stretch',
      maxWidth: 520,
      width: '100%',
      marginHorizontal: 'auto',
      padding: 16,
      gap: 8,
    },
    hint: { fontSize: 13, color: c.muted, textAlign: 'center', marginBottom: 2 },
    row: {
      flexDirection: 'row',
      gap: 8,
      justifyContent: 'center',
      alignItems: 'center',
      flexWrap: 'wrap',
    },
    sizeRow: { flexDirection: 'row', gap: 6, padding: 6 },
    emptyTitle: {
      fontSize: 18,
      fontWeight: '700',
      color: c.ink,
      letterSpacing: -0.3,
      marginTop: 6,
    },
    emptyText: {
      fontSize: 14,
      color: c.muted,
      textAlign: 'center',
      marginTop: 6,
      lineHeight: 20,
    },
  });
