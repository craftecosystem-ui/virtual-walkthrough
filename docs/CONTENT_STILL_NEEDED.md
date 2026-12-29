<picture>
  <source media="(prefers-color-scheme: dark)" srcset="readme-kit/assets/divider-dark.svg">
  <img src="readme-kit/assets/divider-light.svg" width="100%" alt="">
</picture>

# <img src="readme-kit/assets/icons/archive.svg" width="32" align="top" alt="">&nbsp; Content still needed from the workshop

The museum no longer tells visitors that anything is missing. Where the workshop's own material has
not arrived, an item shows a neutral, shorter version of itself, or is hidden. This list is what is
still needed to replace those stand-ins. In the admin, untick **Needs content from the workshop** on
each item once its real material is in. For makers, untick **Hidden from visitors**.

```mermaid
%%{init: {"theme":"base","fontFamily":"Inter, ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif","themeVariables":{"fontSize":"15px","primaryColor":"#F2E9FE","primaryTextColor":"#1E1B2E","primaryBorderColor":"#9148D2","secondaryColor":"#FAEECD","secondaryTextColor":"#1E1B2E","secondaryBorderColor":"#CD9200","tertiaryColor":"#F3F1FA","tertiaryTextColor":"#1E1B2E","tertiaryBorderColor":"#A7A3BC","mainBkg":"#F2E9FE","nodeBorder":"#9148D2","nodeTextColor":"#1E1B2E","lineColor":"#AA69E9","textColor":"#857F9E","edgeLabelBackground":"#F9F5FF","clusterBkg":"#F9F5FF","clusterBorder":"#D6B6FB","titleColor":"#762CB1","noteBkgColor":"#FAEECD","noteTextColor":"#1E1B2E","noteBorderColor":"#CD9200","actorBkg":"#F2E9FE","actorBorder":"#9148D2","actorTextColor":"#1E1B2E","actorLineColor":"#AA69E9","signalColor":"#AA69E9","signalTextColor":"#857F9E","labelBoxBkgColor":"#F2E9FE","labelBoxBorderColor":"#9148D2","labelTextColor":"#1E1B2E","loopTextColor":"#857F9E","activationBkgColor":"#E7D5FE","activationBorderColor":"#9148D2","sequenceNumberColor":"#FFFFFF","transitionColor":"#AA69E9","transitionLabelColor":"#857F9E","stateLabelColor":"#1E1B2E","stateBkg":"#F2E9FE","compositeBackground":"#F9F5FF","compositeTitleBackground":"#F2E9FE","attributeBackgroundColorOdd":"#FFFFFF","attributeBackgroundColorEven":"#F9F5FF","relationColor":"#AA69E9","relationLabelBackground":"#F9F5FF","relationLabelColor":"#1E1B2E"}}}%%
stateDiagram-v2
  [*] --> StandIn: bundled default
  StandIn: Stand-in, placeholder true
  StandIn --> Ready: workshop material loaded
  Ready: Real material, box still ticked
  Ready --> Live: untick Needs content
  Live: Real item
  Live --> [*]
```

The admin's **Checklist** page lists, per item, what is still missing and exports it as a CSV for the workshop.

| What | Where in the museum | What is shown meanwhile |
|---|---|---|
| Year and real size of the workshop's 20 textiles (their photographs, makers and captions are in — `src/museum/config/workshopTextiles.ts`, images by `scripts/import-workshop-textiles.mjs`) | The 5 heroes, the reveal wall, Galleries A–D | Each fitted to its frame; no year shown |
| Optional: the workshop's own works for the 21 slots now holding open-access museum textiles (Art Institute of Chicago, Cleveland Museum of Art, Cooper Hewitt; all CC0, credited — `src/museum/config/sourcedTextiles.ts`, images by `scripts/import-sourced-textiles.mjs`) | Gallery A salon and island faces, craft court, Gallery D, atrium, reception | Documented historical Indian printed textiles, each with its museum's record and real size |
| 3D scans of the 9 printing blocks (`block-01 … block-09`) and of the two centrepiece blocks | Hand-block tables, craft court, Gallery D | Modelled blocks |
| The workshop's word on the texts of the 5 craft boards and of 19 pieces in the workshop hall and the courtyard ([where each fact is from](PANEL_SOURCES.md), [questions for the printers](LETTER_TO_THE_PRINTERS.md)) | Product wall, Gallery D, Craft Workshop Hall, Dye Garden Courtyard | Texts from museum pages, the Geographical Indications Registry and the workshop's own captions |
| What is in two of the dye vats, "Ochre" (an earth or a plant?) and "IV" | Craft Workshop Hall | The vats can be looked at but open no panel. The first description written for one opens it. |
| Species list for the dye-plant beds | Courtyard | "A planting bed for dye plants." |
| Craft-cluster locations for the India map | Gallery D map wall | Map without pins. Pins are drawn only once the map item's *Needs content* box is unticked. |
| Films: welcome, theatre feature, two process films, two "Meet the maker" portraits | Atrium, theatre, workshop | Animated films, drawn by the museum’s own generator; the two portraits show parts of the two process films. No words are drawn into the pictures. The museum writes the titles over the four wall films in the visitor’s language, with the line “An animated film, made for this museum”. The theatre film still holds a speaker test: tones that go from speaker to speaker, with a drawing of the speakers. Footage from the workshop can take their place at any time. |
| Volumetric (Gaussian splat) recordings of a printer at work | Workshop, beside printing tables II and IV | A glowing seated figure with the card "The printer's place" |
| Maker profiles (name, cluster, biography, portrait, links), with the maker's consent | "Meet the maker" cards, `/makers/<id>`, shop links | Nothing: stand-in profiles are hidden from visitors |
| Shop: real products, makers, "Visit the maker" / "Buy" / "Online shop" links | Museum Shop | Folded textiles, no links |
| Sample book and design drawings | Reading Room | Generated from the museum's own motifs |
| Capture guide and publications (links) | Reading Room, Resources board | Only the text guide is listed |
| A fluent reader for each of the twenty-two languages beside English. None has been read by one yet, the texts of the craft boards and the workshop pieces included. Most needed: Kashmiri, Sindhi, Manipuri, Bodo and Santali | Everywhere (`src/museum/i18n/words/<language>.json`) | Drafts, and the museum says so |
| Final partner credit wording | Reception partners wall | Logos with "Presented by" / "In collaboration with" |

## What the live database holds

The live database was brought in line with the bundled content through the admin API on 20 and 21 November 2026:
the 41 frames (`scripts/sync-workshop-content.mjs`, after `import-workshop-textiles.mjs` and
`import-sourced-textiles.mjs` wrote the images), the salon's key panel and the six team pieces' descriptions.
On 21 November `GET /api/content` carried no stand-in wording in any artwork; what is still a stand-in there is
what the table above lists (the 9 blocks, 5 of the 6 panels, the 6 films and 65 of the 138 objects). The scripts
only replace an item while it is still exactly as seeded, so a curator's edit is never overwritten; running them
again changes nothing.
