"use strict";

// Register locally-served com.nahdig.rpg.* records so the at:// loaders work
// without publishing to a PDS. Fetches generated assets and wires them into
// rpg_sprite.local_records, which both rpg_sprite and rpg_object check before
// any network I/O.
//
// Usage:
//   rpg_local.setup("barracks/").then(function () {
//     controller.player("user").spawn_barracks({});
//   });

class rpg_local {
  static async setup(base) {
    base = base.replace(/\/+$/, "") + "/";
    var object = await rpg_local.fetch_json(base + "object.json");
    var object_uri = "at://did:demo:barracks/com.nahdig.rpg.object/self";
    rpg_sprite.local_records[object_uri] = { value: object };
    var phase_uris = (object.content && object.content.phaseSprites) || [];
    for (var i = 0; i < phase_uris.length; i++) {
      var uri = phase_uris[i];
      var rkey = uri.split("/").pop();
      var record = await rpg_local.fetch_json(base + "sprite." + rkey + ".json");
      var blob = await rpg_local.fetch_bytes(base + "sprite." + rkey + ".png");
      rpg_sprite.local_records[uri] = { value: record, blob: blob };
    }
    return object;
  }
  // Register a single local record (no sprite pipeline). Used for land items
  // and other record-only objects served from a directory.
  static async setup_record(base, file, uri) {
    base = base.replace(/\/+$/, "") + "/";
    var record = await rpg_local.fetch_json(base + file);
    rpg_sprite.local_records[uri] = { value: record };
    return record;
  }
  static async fetch_json(url) {
    var response = await fetch(url);
    if (!response.ok) {
      throw new Error(url + " -> " + response.status + " " + response.statusText);
    }
    return response.json();
  }
  static async fetch_bytes(url) {
    var response = await fetch(url);
    if (!response.ok) {
      throw new Error(url + " -> " + response.status + " " + response.statusText);
    }
    return response.arrayBuffer();
  }
}
window.rpg_local = rpg_local;
unit_loaded();
