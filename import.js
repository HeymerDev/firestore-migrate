const admin = require("firebase-admin");
const fs = require("fs");
const { Timestamp } = require("firebase-admin/firestore");

admin.initializeApp({
  credential: admin.credential.cert(require("./llave-firebase-prueba.json")),
});

const db = admin.firestore();

function reviveDatesDeep(value) {
  // Array
  if (Array.isArray(value)) {
    return value.map(reviveDatesDeep);
  }

  // Timestamp serializado
  if (
    value &&
    typeof value === "object" &&
    "_seconds" in value &&
    "_nanoseconds" in value
  ) {
    return new Timestamp(value._seconds, value._nanoseconds);
  }

  // Objeto normal
  if (value && typeof value === "object") {
    const fixed = {};
    for (const key in value) {
      fixed[key] = reviveDatesDeep(value[key]);
    }
    return fixed;
  }

  return value;
}

const BATCH_LIMIT = 150;

/**
 * Importa recursivamente usando batches
 */
async function importCollectionRecursive(ref, data) {
  let batch = db.batch();
  let operationCount = 0;

  async function commitBatch() {
    if (operationCount === 0) return;
    await batch.commit();
    batch = db.batch();
    operationCount = 0;
  }

  for (const doc of data) {
    if (!doc || typeof doc !== "object") continue;

    const { id, ...docData } = doc;
    const subcollections = {};

    for (const key in docData) {
      if (
        Array.isArray(docData[key]) &&
        docData[key].length > 0 &&
        typeof docData[key][0] === "object" &&
        docData[key][0] !== null &&
        "id" in docData[key][0]
      ) {
        subcollections[key] = docData[key];
        delete docData[key];
      }
    }

    const docRef = id ? ref.doc(String(id)) : ref.doc();

    const fixedData = reviveDatesDeep(docData);
    batch.set(docRef, fixedData);

    operationCount++;

    if (operationCount >= BATCH_LIMIT) {
      await commitBatch();
    }

    // subcolecciones (fuera del batch, porque son otros refs)
    for (const subColName in subcollections) {
      await importCollectionRecursive(
        docRef.collection(subColName),
        subcollections[subColName],
      );
    }
  }

  await commitBatch();
}

(async () => {
  try {
    const backup = JSON.parse(fs.readFileSync("backup-prueba.json", "utf-8"));

    for (const colName in backup) {
      console.log(`Importando colección: ${colName}`);
      await importCollectionRecursive(db.collection(colName), backup[colName]);
    }

    console.log("✅ Importación completada sin timeout");
  } catch (err) {
    console.error("❌ Error importando backup:", err);
  }
})();
