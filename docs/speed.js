window.speedRuns = {
  "Schaffer–Exl AD": {
    "seconds": 0.114283815,
    "fields_per_s": 8960.14890647464,
    "batch": 256,
    "streams": 1,
    "kind": "graph",
    "reserved_MiB": 2136.0,
    "trials": [
      0.114271141,
      0.114283815,
      0.114375428
    ],
    "eager_rms": 0.0,
    "eager_max_abs": 0.0,
    "candidates": 4,
    "error": 1.786074939707795,
    "agree": 0,
    "mean_mx": -0.6277359457112652
  },
  "FNO": {
    "seconds": 0.115401315,
    "fields_per_s": 8873.382422028726,
    "batch": 512,
    "streams": 1,
    "kind": "graph",
    "reserved_MiB": 16986.0,
    "trials": [
      0.115372053,
      0.115401315,
      0.115435009
    ],
    "eager_rms": 0.0,
    "eager_max_abs": 0.0,
    "candidates": 15,
    "error": 0.639392477125165,
    "agree": 1024,
    "mean_mx": 0.84256700977528
  },
  "U-Net": {
    "seconds": 0.21057994,
    "fields_per_s": 4862.761381734652,
    "batch": 128,
    "streams": 2,
    "kind": "graph",
    "reserved_MiB": 15632.0,
    "trials": [
      0.210389272,
      0.21057994,
      0.210837125
    ],
    "eager_rms": 0.0,
    "eager_max_abs": 0.0,
    "candidates": 15,
    "error": 1.635960265181577,
    "agree": 0,
    "mean_mx": -0.36433303926187166
  },
  "FLARE": {
    "seconds": 2.744094779,
    "fields_per_s": 373.16495327948,
    "batch": 128,
    "streams": 4,
    "kind": "graph",
    "reserved_MiB": 11798.0,
    "trials": [
      2.744094779,
      2.738694047,
      2.755378003
    ],
    "eager_rms": 0.0,
    "eager_max_abs": 0.0,
    "candidates": 21,
    "error": 1.746280687148367,
    "agree": 63,
    "mean_mx": -0.5398046111595742,
    "operator": {
      "exact": true,
      "same_card": true,
      "applied": true,
      "variant": "fuse",
      "base": 3.377260757,
      "optimized": 2.744094779,
      "control_trials": [
        3.382285441,
        3.377260757,
        3.37680241
      ],
      "candidate_trials": [
        2.744094779,
        2.738694047,
        2.755378003
      ],
      "original_trials": [
        3.380389899,
        3.356815704,
        3.369999556
      ],
      "batch": 128,
      "streams": 4,
      "sweep": {
        "4": [
          2.781167718,
          2.740891929,
          2.732451671
        ],
        "8": [
          2.744122303,
          2.746999743,
          2.744901038
        ]
      }
    }
  },
  "CNO-FM": {
    "seconds": 7.245949899,
    "fields_per_s": 141.3203257369086,
    "batch": 32,
    "streams": 1,
    "kind": "graph",
    "reserved_MiB": 3904.0,
    "trials": [
      7.245754423,
      7.245996253,
      7.245949899
    ],
    "eager_rms": 0.0,
    "eager_max_abs": 0.0,
    "candidates": 11,
    "error": 1.1486165541624762,
    "agree": 1024,
    "mean_mx": 0.362662417030144
  },
  "DPOT-Ti": {
    "seconds": 7.989393441,
    "fields_per_s": 128.16993024089075,
    "batch": 128,
    "streams": 2,
    "kind": "graph",
    "reserved_MiB": 62878.0,
    "trials": [
      7.989393441,
      7.988717355,
      7.990213853
    ],
    "eager_rms": 6.607580249292532e-07,
    "eager_max_abs": 1.9371509552001953e-06,
    "candidates": 15,
    "error": 1.974644845262254,
    "agree": 0,
    "mean_mx": -0.9712334782234393
  },
  "MagneX": {
    "seconds": 240.004683883,
    "fields_per_s": 4.266583399260617,
    "batch": 128,
    "streams": 2,
    "kind": "graph",
    "reserved_MiB": 4622.0,
    "trials": [
      238.990927191,
      240.201610605,
      240.004683883
    ],
    "eager_rms": 0.0,
    "eager_max_abs": 0.0,
    "candidates": 10,
    "error": 0.0333269050643146,
    "agree": 1024,
    "mean_mx": 0.9694885659700958
  },
  "NeuralMAG": {
    "seconds": 244.446883571,
    "fields_per_s": 4.189049109732575,
    "batch": 128,
    "streams": 2,
    "kind": "graph",
    "reserved_MiB": 2834.0,
    "trials": [
      244.529642256,
      242.607720367,
      244.446883571
    ],
    "eager_rms": 0.0,
    "eager_max_abs": 0.0,
    "candidates": 10,
    "error": 0.3124358177935672,
    "agree": 1024,
    "mean_mx": 0.9735194818058517
  }
};
