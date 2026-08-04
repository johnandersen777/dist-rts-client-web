"use strict";

// Load an RPG actor sprite sheet straight from an atproto at:// URI.
//
// The at:// URI points at an actor.rpg.sprite record:
//
//   at://<did>/actor.rpg.sprite/<rkey>
//
// Loading steps (all public, unauthenticated XRPC):
//   1. resolve the DID to its PDS host (DID document -> #atproto_pds)
//   2. com.atproto.repo.getRecord -> sheet metadata + spriteSheet blob ref
//   3. com.atproto.sync.getBlob -> sprite sheet bytes
//   4. wrap the bytes in a Blob URL so the browser can draw them
//
// Usage:
//   rpg_sprite.load("at://did:plc:.../actor.rpg.sprite/self")
//     .then(function (sprite) { img = sprite.image; ... })
//
// The same at:// URI is cached, so every actor sharing a sprite reuses
// one Image and one blob download.

class rpg_sprite {
  constructor(at_uri, pds, value, image) {
    this.at_uri = at_uri;
    // The at:// URI of the sprite record
    this.uri = at_uri;
    // PDS host the record was fetched from
    this.pds = pds;
    // The parsed record value
    this.value = value;
    // Browser Image with the sprite sheet loaded
    this.image = image;
    // Sheet metadata straight from the record
    this.frameWidth = value.frameWidth || 0;
    this.frameHeight = value.frameHeight || 0;
    this.columns = value.columns || 0;
    this.rows = value.rows || 0;
    this.frames = value.frames || 0;
    this.animationSpeed = value.animationSpeed || 0;
    this.width = value.width || image.width || 0;
    this.height = value.height || image.height || 0;
    // Blob metadata
    var blob = value.spriteSheet || {};
    this.cid = blob.ref && blob.ref.$link ? blob.ref.$link : null;
    this.mimeType = blob.mimeType || "image/png";
    this.size = blob.size || 0;
  }
  // Default actor sprite used by the game
  static default_uri() {
    return "at://did:plc:5svqtrhheairglgiiyvutzik/actor.rpg.sprite/self";
  }
  // Standard walk cycle frame order. 3-column sheets use [0,1,2,1]
  // (step, idle, step, idle); other widths ping-pong across all columns.
  static walk_order(columns) {
    if (columns === 3) {
      return [0, 1, 2, 1];
    }
    var order = [];
    for (var i = 0; i < columns; i++) {
      order.push(i);
    }
    for (var j = columns - 2; j > 0; j--) {
      order.push(j);
    }
    return order;
  }
  // Default idle frame: 1 for 3-column sheets, 0 otherwise
  static idle_frame(columns) {
    return columns === 3 ? 1 : 0;
  }
  // Load (and cache) a sprite from an at:// URI
  static load(at_uri) {
    if (rpg_sprite.cache[at_uri]) {
      return rpg_sprite.cache[at_uri];
    }
    var promise = rpg_sprite.fetch_sprite(at_uri);
    // Keep failed loads out of the cache so a later retry can succeed
    promise.catch(function () {
      delete rpg_sprite.cache[at_uri];
    });
    rpg_sprite.cache[at_uri] = promise;
    return promise;
  }
  static async fetch_sprite(at_uri) {
    // Local override: records registered in local_records (see rpg_local)
    // skip the network and use a pre-fetched blob. Lets generated sprites
    // load without publishing to a PDS.
    var local = rpg_sprite.local_records[at_uri];
    if (local) {
      var local_image = await rpg_sprite.blob_image(
        local.blob, local.value.spriteSheet.mimeType || "image/png");
      return new rpg_sprite(at_uri, "local", local.value, local_image);
    }
    var parsed = rpg_sprite.parse_at_uri(at_uri);
    var did = await rpg_sprite.resolve_did(parsed.did);
    var pds = await rpg_sprite.resolve_pds(did);
    var record = await rpg_sprite.get_record(
      pds, did, parsed.collection, parsed.rkey);
    var value = record.value;
    if (!value.spriteSheet || !value.spriteSheet.ref) {
      throw new Error("Record " + at_uri + " has no spriteSheet blob");
    }
    var bytes = await rpg_sprite.get_blob(
      pds, did, value.spriteSheet.ref.$link);
    var image = await rpg_sprite.blob_image(bytes, value.spriteSheet.mimeType);
    return new rpg_sprite(at_uri, pds, value, image);
  }
  // at://<authority>/<collection>/<rkey>
  static parse_at_uri(at_uri) {
    var rest = at_uri.replace(/^at:\/\//, "");
    var parts = rest.split("/");
    if (parts.length < 3) {
      throw new Error("Malformed at:// URI: " + at_uri);
    }
    return {
      did: parts[0],
      collection: parts[1],
      rkey: parts[2],
    };
  }
  // Turn a handle or DID into a DID
  static async resolve_did(authority) {
    if (authority.indexOf("did:") === 0) {
      return authority;
    }
    var result = await rpg_sprite.fetch_json(
      "https://bsky.social/xrpc/com.atproto.identity.resolveHandle" +
      "?handle=" + encodeURIComponent(authority));
    return result.did;
  }
  // Find the account's PDS host from its DID document
  static async resolve_pds(did) {
    var doc;
    if (did.indexOf("did:plc:") === 0) {
      doc = await rpg_sprite.fetch_json("https://plc.directory/" + did);
    } else if (did.indexOf("did:web:") === 0) {
      var host = did.replace(/^did:web:/, "");
      doc = await rpg_sprite.fetch_json(
        "https://" + host + "/.well-known/did.json");
    } else {
      throw new Error("Unsupported DID method: " + did);
    }
    var pds = rpg_sprite.pds_from_did_doc(doc);
    if (!pds) {
      throw new Error("No #atproto_pds service in DID document for " + did);
    }
    return pds.replace(/\/+$/, "");
  }
  // Pull the #atproto_pds service endpoint out of a DID document
  static pds_from_did_doc(doc) {
    var services = doc.service || [];
    for (var i = 0; i < services.length; i++) {
      var service = services[i];
      if (service.type === "AtprotoPersonalDataServer" &&
        service.id && service.id.indexOf("#atproto_pds") !== -1) {
        return service.serviceEndpoint;
      }
    }
    return null;
  }
  // Fetch a record via com.atproto.repo.getRecord
  static async get_record(pds, did, collection, rkey) {
    return rpg_sprite.fetch_json(
      pds + "/xrpc/com.atproto.repo.getRecord" +
      "?repo=" + encodeURIComponent(did) +
      "&collection=" + encodeURIComponent(collection) +
      "&rkey=" + encodeURIComponent(rkey));
  }
  // Download a blob via com.atproto.sync.getBlob
  static async get_blob(pds, did, cid) {
    var response = await fetch(
      pds + "/xrpc/com.atproto.sync.getBlob" +
      "?did=" + encodeURIComponent(did) +
      "&cid=" + encodeURIComponent(cid));
    if (!response.ok) {
      throw new Error("getBlob " + response.status + " " + response.statusText);
    }
    return response.arrayBuffer();
  }
  // Fetch JSON, throwing on HTTP or decode errors
  static async fetch_json(url) {
    var response = await fetch(url);
    if (!response.ok) {
      throw new Error(url + " -> " + response.status + " " + response.statusText);
    }
    var body = await response.json();
    return body;
  }
  // Turn blob bytes into a browser Image via a Blob URL
  static blob_image(bytes, mimeType) {
    return new Promise(function (resolve, reject) {
      var blob = new Blob([bytes], { type: mimeType || "image/png" });
      var url = URL.createObjectURL(blob);
      var image = new Image();
      image.onload = function () {
        resolve(image);
      };
      image.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error("Could not decode image " + mimeType));
      };
      image.src = url;
    });
  }
}
rpg_sprite.cache = {};
// Offline record override map: at:// URI -> { value, blob? }. Shared by
// rpg_sprite and rpg_object; blob is the raw sprite sheet bytes.
rpg_sprite.local_records = {};
window.rpg_sprite = rpg_sprite;
unit_loaded();
