"use strict";

// Load a com.nahdig.rpg.object record straight from an atproto at:// URI.
//
// The at:// URI points at a com.nahdig.rpg.object record:
//
//   at://<did>/com.nahdig.rpg.object/<rkey>
//
// Loading steps are the same public, unauthenticated XRPC pipeline as
// rpg_sprite, reusing its transport statics:
//   1. parse the at:// URI
//   2. resolve the DID to its PDS host (DID document -> #atproto_pds)
//   3. com.atproto.repo.getRecord -> the object record
//   4. (optional) load the object's sprite via rpg_sprite.load
//
// Usage:
//   rpg_object.load("at://did:plc:.../com.nahdig.rpg.object/barracks")
//     .then(function (obj) {
//       obj.kind;                 // "building", "sign", "cart", or ""
//       obj.building;             // typed content, or null
//       obj.load_sprite();        // -> Promise<rpg_sprite> or null
//     });
//
// The content field is an open union; the $type discriminates the kind, so
// there is no enum to update when a new kind lexicon is published. Unknown
// kinds keep this.kind set but no typed view.

class rpg_object {
  constructor(at_uri, pds, value) {
    this.at_uri = at_uri;
    // The at:// URI of the object record
    this.uri = at_uri;
    // PDS host the record was fetched from
    this.pds = pds;
    // The parsed record value
    this.value = value;
    this.name = value.name || "";
    this.owner = value.owner || null;
    // at:// refs to the object's sprite and generator records
    this.sprite_uri = value.sprite || null;
    this.generator_uri = value.generator || null;
    // The open union content, dispatched by $type
    this.content = value.content || {};
    this.kind = this.content.$type ? this.content.$type.split(".").pop() : "";
    // Typed views of the union content, null unless the $type matches
    this.building = this.kind === "building" ? this.content : null;
    this.sign = this.kind === "sign" ? this.content : null;
    this.cart = this.kind === "cart" ? this.content : null;
    this.road = this.kind === "road" ? this.content : null;
    this.marketCircle = this.kind === "marketCircle" ? this.content : null;
  }
  // Load (and cache) an object from an at:// URI
  static load(at_uri) {
    if (rpg_object.cache[at_uri]) {
      return rpg_object.cache[at_uri];
    }
    var promise = rpg_object.fetch_object(at_uri);
    // Keep failed loads out of the cache so a later retry can succeed
    promise.catch(function () {
      delete rpg_object.cache[at_uri];
    });
    rpg_object.cache[at_uri] = promise;
    return promise;
  }
  static async fetch_object(at_uri) {
    // Local override, same registry as rpg_sprite (see rpg_local)
    var local = rpg_sprite.local_records[at_uri];
    if (local) {
      return new rpg_object(at_uri, "local", local.value);
    }
    var parsed = rpg_sprite.parse_at_uri(at_uri);
    var did = await rpg_sprite.resolve_did(parsed.did);
    var pds = await rpg_sprite.resolve_pds(did);
    var record = await rpg_sprite.get_record(
      pds, did, parsed.collection, parsed.rkey);
    return new rpg_object(at_uri, pds, record.value);
  }
  // Load the object's sprite sheet, if it has one. Reuses the rpg_sprite
  // cache, so sharing a sprite across objects costs one blob download.
  load_sprite() {
    if (!this.sprite_uri) {
      return Promise.resolve(null);
    }
    return rpg_sprite.load(this.sprite_uri);
  }
}
rpg_object.cache = {};
window.rpg_object = rpg_object;
unit_loaded();
