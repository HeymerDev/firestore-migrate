const admin = require("firebase-admin");
const fs = require("fs");

admin.initializeApp({
  credential: admin.credential.cert(require("./llave-react-firebase.json")),
});

const db = admin.firestore();

/**
 * Función recursiva para obtener documentos y subcolecciones
 */
async function getCollectionRecursive(ref) {
  const snapshot = await ref.get();
  const result = [];

  for (const doc of snapshot.docs) {
    const docData = { id: doc.id, ...doc.data() };

    // Listar subcolecciones del documento
    const subcollections = await doc.ref.listCollections();
    for (const subCol of subcollections) {
      docData[subCol.id] = await getCollectionRecursive(subCol);
    }

    result.push(docData);
  }

  return result;
}

(async () => {
  try {
    const collections = await db.listCollections(); // Todas las colecciones raíz
    const backup = {};

    for (const col of collections) {
      backup[col.id] = await getCollectionRecursive(col);
    }

    fs.writeFileSync("backup-prueba.json", JSON.stringify(backup, null, 2));
    console.log("Backup completado!");
  } catch (err) {
    console.error("Error haciendo backup:", err);
  }
})();
