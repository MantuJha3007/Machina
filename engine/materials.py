"""Material table. Units: MPa, kg/m^3.

Values are typical handbook figures for prototyping. They are NOT certified data:
confirm against the supplier datasheet before making a real part.
"""

_SOURCE = "Typical handbook value; confirm against supplier datasheet"

MATERIALS = {
    "al6061t6": {"name": "Aluminium 6061-T6", "E": 68900.0, "nu": 0.33, "density": 2700.0, "yield": 276.0},
    "al7075t6": {"name": "Aluminium 7075-T6", "E": 71700.0, "nu": 0.33, "density": 2810.0, "yield": 503.0},
    "s235": {"name": "Structural steel S235", "E": 210000.0, "nu": 0.30, "density": 7850.0, "yield": 235.0},
    "ti64": {"name": "Titanium Ti-6Al-4V", "E": 113800.0, "nu": 0.342, "density": 4430.0, "yield": 880.0},
}
for _m in MATERIALS.values():
    _m["source"] = _SOURCE
