/* Reproducible positions from scripts/validate-puzzles.cjs. */
const BIM_PUZZLES = [
  {
    "id": "mate-1",
    "label": "Italian attack",
    "kind": "mate",
    "moves": [
      "e2e4",
      "e7e5",
      "f1c4",
      "b8c6",
      "d1h5",
      "g8f6"
    ],
    "validated": [
      "h5f7"
    ]
  },
  {
    "id": "mate-2",
    "label": "Fool’s mate",
    "kind": "mate",
    "moves": [
      "f2f3",
      "e7e5",
      "g2g4"
    ],
    "validated": [
      "d8h4"
    ]
  },
  {
    "id": "mate-3",
    "label": "Legal’s mate",
    "kind": "mate",
    "moves": [
      "e2e4",
      "e7e5",
      "g1f3",
      "b8c6",
      "f1c4",
      "d7d6",
      "b1c3",
      "c8g4",
      "h2h3",
      "g4h5",
      "f3e5",
      "h5d1",
      "c4f7",
      "e8e7"
    ],
    "validated": [
      "c3d5"
    ]
  },
  {
    "id": "mate-4",
    "label": "Caro–Kann smothered mate",
    "kind": "mate",
    "moves": [
      "e2e4",
      "c7c6",
      "d2d4",
      "d7d5",
      "b1c3",
      "d5e4",
      "c3e4",
      "b8d7",
      "d1e2",
      "g8f6"
    ],
    "validated": [
      "e4d6"
    ]
  },
  {
    "id": "mate-5",
    "label": "Budapest trap",
    "kind": "mate",
    "moves": [
      "d2d4",
      "g8f6",
      "c2c4",
      "e7e5",
      "d4e5",
      "f6g4",
      "c1f4",
      "b8c6",
      "g1f3",
      "f8b4",
      "b1d2",
      "d8e7",
      "a2a3",
      "g4e5",
      "a3b4"
    ],
    "validated": [
      "e5d3"
    ]
  },
  {
    "id": "mate-6",
    "label": "Blackburne trap",
    "kind": "mate",
    "moves": [
      "e2e4",
      "e7e5",
      "g1f3",
      "b8c6",
      "f1c4",
      "c6d4",
      "f3e5",
      "d8g5",
      "e5f7",
      "g5g2",
      "h1f1",
      "g2e4",
      "c4e2"
    ],
    "validated": [
      "d4f3"
    ]
  },
  {
    "id": "material-1",
    "label": "Vienna · fork",
    "kind": "material",
    "moves": [
      "e2e4",
      "e7e5",
      "b1c3",
      "g8f6",
      "f1c4",
      "f6e4",
      "d1h5",
      "e4d6",
      "c4b3",
      "b8c6",
      "c3b5",
      "g7g6",
      "h5f3",
      "f7f5",
      "f3d5",
      "d8e7"
    ],
    "validated": [
      "b5c7"
    ]
  },
  {
    "id": "material-2",
    "label": "Vienna · the exposed queen",
    "kind": "material",
    "moves": [
      "e2e4",
      "e7e5",
      "b1c3",
      "g8f6",
      "f2f4",
      "e5f4",
      "e4e5",
      "d8e7",
      "d1e2",
      "e7e5"
    ],
    "validated": [
      "e2e5"
    ]
  },
  {
    "id": "material-3",
    "label": "Scandinavian · the queen steps forward",
    "kind": "material",
    "moves": [
      "e2e4",
      "d7d5",
      "e4d5",
      "d8d5",
      "b1c3",
      "d5b5"
    ],
    "validated": [
      "c3b5",
      "f1b5"
    ]
  },
  {
    "id": "material-4",
    "label": "Queen’s Gambit · the queen steps forward",
    "kind": "material",
    "moves": [
      "d2d4",
      "d7d5",
      "c2c4",
      "d5c4",
      "e2e3",
      "b8c6",
      "f1c4",
      "d8d5"
    ],
    "validated": [
      "c4d5"
    ]
  },
  {
    "id": "material-5",
    "label": "Italian · knight fork",
    "kind": "material",
    "moves": [
      "e2e4",
      "e7e5",
      "g1f3",
      "b8c6",
      "f1c4",
      "d8g5"
    ],
    "validated": [
      "f3g5",
      "c4f7"
    ]
  },
  {
    "id": "material-6",
    "label": "Vienna · open center",
    "kind": "material",
    "moves": [
      "e2e4",
      "e7e5",
      "b1c3",
      "g8f6",
      "f2f4",
      "d7d5",
      "f4e5",
      "f6e4",
      "g1f3",
      "e4f2"
    ],
    "validated": [
      "e1f2"
    ]
  }
];
if(typeof module==="object")module.exports=BIM_PUZZLES;
