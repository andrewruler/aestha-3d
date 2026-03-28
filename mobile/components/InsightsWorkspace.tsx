import React from "react";
import { Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import SpecComparisonCard from "./SpecComparisonCard";

type SemanticItem = { id: string; name: string; brand?: string; image?: string; category?: string; materials?: unknown[]; fit_profile?: Record<string, unknown>; technical_features?: string[] };

export type OutfitConceptProp = {
  aesthetic_archetype?: string;
  description?: string;
  ideal_specs?: {
    top?: { material?: string; cut?: string; color_palette?: string };
    bottom?: { material?: string; cut?: string; color_palette?: string };
  };
  semantic_matches?: { top?: SemanticItem[]; bottom?: SemanticItem[] };
};

type Props = {
  styleArchetype?: {
    mbti_equivalent?: string;
    silhouette_geometry?: string;
  };
  synthesisOutfit?: { category?: string; description?: string; search_term?: string }[];
  outfitConcepts?: OutfitConceptProp[] | null;
  semanticTop?: SemanticItem[];
  semanticBottom?: SemanticItem[];
  onPickCategory: (category: "tops" | "bottoms" | "one-pieces") => void;
  onSelectSemantic: (itemId: string, item?: SemanticItem) => void;
};

export default function InsightsWorkspace({
  styleArchetype,
  synthesisOutfit,
  outfitConcepts,
  semanticTop,
  semanticBottom,
  onPickCategory,
  onSelectSemantic,
}: Props) {
  const hasOutfitConcepts = Array.isArray(outfitConcepts) && outfitConcepts.length > 0;
  const hasAnyStyle = hasOutfitConcepts || !!styleArchetype?.mbti_equivalent || !!styleArchetype?.silhouette_geometry || (synthesisOutfit?.length ?? 0) > 0;
  const styleLabel = (styleArchetype?.mbti_equivalent?.trim()) || outfitConcepts?.[0]?.aesthetic_archetype || "Personalized style";

  return (
    <View style={styles.workspaceCard}>
      <Text style={styles.workspaceTitle}>AI Command Center</Text>
      <Text style={styles.workspaceSub}>
        Use your profile analysis to jump directly into curated categories.
      </Text>
      {hasAnyStyle && (
        <View style={styles.workspaceLine}>
          <Text style={styles.workspaceLineTitle}>STYLE ARCHETYPE</Text>
          <Text style={styles.workspaceLineText}>{styleLabel}</Text>
          {!!styleArchetype?.silhouette_geometry && (
            <Text style={styles.workspaceLineText}>{styleArchetype.silhouette_geometry}</Text>
          )}
        </View>
      )}
      <View style={styles.quickActionRow}>
        <TouchableOpacity style={styles.quickActionChip} onPress={() => onPickCategory("tops")}>
          <Text style={styles.quickActionText}>Pick Top</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.quickActionChip} onPress={() => onPickCategory("bottoms")}>
          <Text style={styles.quickActionText}>Pick Bottom</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.quickActionChip} onPress={() => onPickCategory("one-pieces")}>
          <Text style={styles.quickActionText}>Pick One-Piece</Text>
        </TouchableOpacity>
      </View>

      {hasOutfitConcepts ? (
        <View style={styles.workspaceLine}>
          <Text style={styles.workspaceLineTitle}>OUTFIT CONCEPTS BY AESTHETIC</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.archetypeRow}
          >
            {outfitConcepts.map((concept, idx) => {
              const tops = concept.semantic_matches?.top ?? [];
              const bottoms = concept.semantic_matches?.bottom ?? [];
              const idealTop = concept.ideal_specs?.top;
              const idealBottom = concept.ideal_specs?.bottom;
              const firstTop = tops[0];
              const firstBottom = bottoms[0];
              return (
                <View key={`${concept.aesthetic_archetype ?? idx}`} style={styles.archetypeCard}>
                  <Text style={styles.archetypeName}>
                    {concept.aesthetic_archetype ?? "Curated"}
                  </Text>
                  {!!concept.description && (
                    <Text style={styles.archetypeDesc} numberOfLines={2}>
                      {concept.description}
                    </Text>
                  )}
                  <SpecComparisonCard
                    label="Top"
                    idealSpec={idealTop}
                    recommendedItem={firstTop}
                  />
                  <SpecComparisonCard
                    label="Bottom"
                    idealSpec={idealBottom}
                    recommendedItem={firstBottom}
                  />
                  <Text style={styles.matchLabel}>Matches</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.miniRow}>
                    {tops.slice(0, 3).map((item) => (
                      <TouchableOpacity
                        key={`t-${item.id}`}
                        style={styles.miniCard}
                        onPress={() => onSelectSemantic(item.id, item)}
                      >
                        <Image source={{ uri: item.image || "" }} style={styles.miniImage} />
                        <Text style={styles.miniName} numberOfLines={1}>{item.name}</Text>
                      </TouchableOpacity>
                    ))}
                    {bottoms.slice(0, 3).map((item) => (
                      <TouchableOpacity
                        key={`b-${item.id}`}
                        style={styles.miniCard}
                        onPress={() => onSelectSemantic(item.id, item)}
                      >
                        <Image source={{ uri: item.image || "" }} style={styles.miniImage} />
                        <Text style={styles.miniName} numberOfLines={1}>{item.name}</Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </View>
              );
            })}
          </ScrollView>
        </View>
      ) : null}

      {!!synthesisOutfit?.length && !hasOutfitConcepts && (
        synthesisOutfit.map((item, idx) => (
          <View key={`${item.category}-${idx}`} style={styles.workspaceLine}>
            <Text style={styles.workspaceLineTitle}>{(item.category || "item").toUpperCase()}</Text>
            <Text style={styles.workspaceLineText}>
              {item.description || item.search_term || "No recommendation text provided."}
            </Text>
          </View>
        ))
      )}
      {!hasOutfitConcepts && !synthesisOutfit?.length && (
        <Text style={styles.workspaceEmpty}>
          Run a scan and analysis first to unlock AI recommendations.
        </Text>
      )}
      {!!semanticTop?.length && !hasOutfitConcepts && (
        <View style={styles.workspaceLine}>
          <Text style={styles.workspaceLineTitle}>SEMANTIC TOP MATCHES</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.semanticRow}>
            {semanticTop.slice(0, 3).map((item) => (
              <TouchableOpacity
                key={`top-${item.id}`}
                style={styles.semanticCard}
                onPress={() => onSelectSemantic(item.id)}
              >
                <Image source={{ uri: item.image || "" }} style={styles.semanticImage} />
                <View style={styles.semanticContent}>
                  <Text style={styles.semanticBrand} numberOfLines={1}>
                    {item.brand || "Match"}
                  </Text>
                  <Text style={styles.semanticPickText} numberOfLines={2}>
                    {item.name}
                  </Text>
                </View>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      )}
      {!!semanticBottom?.length && !hasOutfitConcepts && (
        <View style={styles.workspaceLine}>
          <Text style={styles.workspaceLineTitle}>SEMANTIC BOTTOM MATCHES</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.semanticRow}>
            {semanticBottom.slice(0, 3).map((item) => (
              <TouchableOpacity
                key={`bottom-${item.id}`}
                style={styles.semanticCard}
                onPress={() => onSelectSemantic(item.id)}
              >
                <Image source={{ uri: item.image || "" }} style={styles.semanticImage} />
                <View style={styles.semanticContent}>
                  <Text style={styles.semanticBrand} numberOfLines={1}>
                    {item.brand || "Match"}
                  </Text>
                  <Text style={styles.semanticPickText} numberOfLines={2}>
                    {item.name}
                  </Text>
                </View>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  workspaceCard: {
    backgroundColor: "#101018",
    borderWidth: 1,
    borderColor: "#26263b",
    borderRadius: 18,
    padding: 14,
    gap: 10,
  },
  workspaceTitle: {
    color: "#f0f0ff",
    fontSize: 14,
    fontWeight: "700",
  },
  workspaceSub: {
    color: "#9ea0bf",
    fontSize: 12,
    lineHeight: 18,
  },
  quickActionRow: {
    flexDirection: "row",
    gap: 8,
    flexWrap: "wrap",
  },
  quickActionChip: {
    borderWidth: 1,
    borderColor: "#3a3a58",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 7,
    backgroundColor: "#1a1a28",
  },
  quickActionText: {
    color: "#dcdcff",
    fontSize: 11,
    fontWeight: "700",
  },
  workspaceLine: {
    borderTopWidth: 1,
    borderTopColor: "#232338",
    paddingTop: 10,
    gap: 4,
  },
  workspaceLineTitle: {
    color: "#bba9ff",
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1,
  },
  workspaceLineText: {
    color: "#e3e3f6",
    fontSize: 12,
    lineHeight: 18,
  },
  workspaceEmpty: {
    color: "#8b8ba7",
    fontSize: 12,
    lineHeight: 18,
  },
  semanticRow: {
    gap: 10,
    paddingRight: 8,
  },
  semanticCard: {
    borderWidth: 1,
    borderColor: "#353552",
    borderRadius: 12,
    width: 170,
    backgroundColor: "#161627",
    marginTop: 6,
    overflow: "hidden",
  },
  semanticImage: {
    width: "100%",
    height: 120,
    backgroundColor: "#0d0d18",
  },
  semanticContent: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 4,
  },
  semanticBrand: {
    color: "#bba9ff",
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.8,
  },
  semanticPickText: {
    color: "#e9e9ff",
    fontSize: 11,
    lineHeight: 16,
  },
  archetypeRow: {
    flexDirection: "row",
    gap: 14,
    paddingRight: 16,
    paddingVertical: 8,
  },
  archetypeCard: {
    width: 280,
    backgroundColor: "#161627",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#353552",
    padding: 12,
  },
  archetypeName: {
    color: "#bba9ff",
    fontSize: 13,
    fontWeight: "700",
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  archetypeDesc: {
    color: "#e3e3f6",
    fontSize: 11,
    lineHeight: 16,
    marginBottom: 10,
  },
  matchLabel: {
    color: "#8f8fb4",
    fontSize: 10,
    fontWeight: "700",
    marginTop: 6,
    marginBottom: 6,
  },
  miniRow: {
    flexDirection: "row",
    gap: 8,
    paddingRight: 8,
  },
  miniCard: {
    width: 80,
    borderRadius: 8,
    overflow: "hidden",
    backgroundColor: "#0d0d18",
    borderWidth: 1,
    borderColor: "#2a2a3d",
  },
  miniImage: {
    width: "100%",
    height: 80,
    backgroundColor: "#1a1a24",
  },
  miniName: {
    color: "#e9e9ff",
    fontSize: 9,
    padding: 4,
  },
});
