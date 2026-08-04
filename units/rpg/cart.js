"use strict";

// A shopping cart. Loads its capacity and durable item refs from a
// com.nahdig.rpg.object record (kind: cart) via rpg_object_unit and draws an
// item count badge. Carts can move, so they keep the default walk animation.
class rpg_cart extends rpg_object_unit {
  constructor(options) {
    options = options || {};
    if (!options.expected_kind) {
      options.expected_kind = "cart";
    }
    super(options);
  }
}
window.unit_types.rpg_cart = rpg_cart;
creation.creator(rpg_cart, "structure_base");
unit_loaded();
