// ==========================================
// TEIL 1: GRUNDLAGEN, DATENBANK UND FOTOS
// ==========================================

const app = document.getElementById("app");

// Ausschliesslich erfundene Testdaten
const TEST_STUDIOS = [
    {
        id: 1,
        ort: "Beispielort",
        adresse: "Musterstrasse 10",
        etablissement: "Studio Beispiel",
        gebaeude: "Gebäude A",
        kontakt: "Testkontakt",
        bemerkung: "Keine Bemerkung"
    },
    {
        id: 2,
        ort: "Musterstadt",
        adresse: "Bahnhofstrasse 5",
        etablissement: "Studio Muster",
        gebaeude: "Gebäude B",
        kontakt: "Testkontakt",
        bemerkung: ""
    }
];

let studios = JSON.parse(
    localStorage.getItem("studioStammdaten") ||
    JSON.stringify(TEST_STUDIOS)
);

// Originale Excel-Arbeitsmappe für den Export behalten
let excelArbeitsmappe = null;
let excelTabellenName = null;
let excelDateiDaten = null;

// Kontrollhistorie lokal auf dem Gerät speichern
const SPEICHER_SCHLUESSEL = "studioKontrollHistorie";

let kontrollHistorie = JSON.parse(
    localStorage.getItem(SPEICHER_SCHLUESSEL) || "{}"
);

const fotoDatenbankBereit = new Promise((resolve, reject) => {
    const anfrage = indexedDB.open("StudioKontrolleFotos", 3);

    anfrage.onupgradeneeded = function(e) {
        const datenbank = e.target.result;

        if (!datenbank.objectStoreNames.contains("fotos")) {
            datenbank.createObjectStore("fotos", {
                keyPath: "id",
                autoIncrement: true
            });
        }

        if (!datenbank.objectStoreNames.contains("excel")) {
            datenbank.createObjectStore("excel");
        }
    };

    anfrage.onsuccess = function(e) {
        fotoDatenbank = e.target.result;
        resolve(fotoDatenbank);
    };

    anfrage.onerror = function() {
        reject(anfrage.error);
    };
});


// ==========================================
// FOTO-FUNKTIONEN
// ==========================================

// Foto zu einem Studio speichern
async function studioFotoSpeichern(
    studioId,
    datei,
    kontrolleId = null
) {
    
    return new Promise((resolve, reject) => {
        const transaktion = fotoDatenbank.transaction(
            ["fotos"],
            "readwrite"
        );

        transaktion.objectStore("fotos").add({
            studioId: studioId,
            kontrolleId: kontrolleId,
            dateiname: datei.name,
            typ: datei.type,
            bild: datei,
            erstellt: new Date().toISOString()
        });

        transaktion.oncomplete = () => resolve();
        transaktion.onerror = () => reject(transaktion.error);
    });
}


// Einzelnes Studio-Foto löschen
async function studioFotoLoeschen(fotoId) {
    await fotoDatenbankBereit;

    return new Promise((resolve, reject) => {
        const transaktion = fotoDatenbank.transaction(
            ["fotos"],
            "readwrite"
        );

        transaktion.objectStore("fotos").delete(fotoId);

        transaktion.oncomplete = () => resolve();
        transaktion.onerror = () => reject(transaktion.error);
    });
}


// Fotos eines Studios laden
async function studioFotosLaden(studioId) {
    await fotoDatenbankBereit;

    return new Promise((resolve, reject) => {
        const transaktion = fotoDatenbank.transaction(
            ["fotos"],
            "readonly"
        );

        const anfrage = transaktion
            .objectStore("fotos")
            .getAll();

        anfrage.onsuccess = function() {
            resolve(
                anfrage.result.filter(
                    foto => String(foto.studioId) === String(studioId)
                )
            );
        };

        anfrage.onerror = () => reject(anfrage.error);
    });
}


// Fotos eines Studios anzeigen
async function studioFotosAnzeigen(studioId) {
    const fotoListe = document.getElementById("studioFotoListe");

    if (!fotoListe) return;

    try {
        const fotos = await studioFotosLaden(studioId);

        fotoListe.innerHTML = "";

        if (fotos.length === 0) {
            fotoListe.textContent = "Noch keine Fotos vorhanden.";
            return;
        }

        fotos.forEach(foto => {
            const container = document.createElement("div");
            container.style.marginTop = "15px";

            const bild = document.createElement("img");
            bild.src = URL.createObjectURL(foto.bild);
            bild.alt = foto.dateiname;
            bild.style.width = "100%";
            bild.style.maxWidth = "300px";
            bild.style.display = "block";
            bild.style.borderRadius = "8px";

            const loeschenButton = document.createElement("button");
            loeschenButton.textContent = "Foto löschen";

            loeschenButton.onclick = async function() {
                if (!confirm("Möchtest du dieses Foto wirklich löschen?")) {
                    return;
                }

                try {
                    await studioFotoLoeschen(foto.id);
                    await studioFotosAnzeigen(studioId);
                } catch (fehler) {
                    console.error(fehler);
                    alert("Das Foto konnte nicht gelöscht werden.");
                }
            };

            container.appendChild(bild);
            container.appendChild(loeschenButton);
            fotoListe.appendChild(container);
        });

    } catch (fehler) {
        console.error(fehler);
        fotoListe.textContent = "Die Fotos konnten nicht geladen werden.";
    }
}


// Alle Fotos eines Studios teilen
async function studioFotosTeilen(studioId) {
    const fotos = await studioFotosLaden(studioId);

    if (fotos.length === 0) {
        alert("Für dieses Studio sind noch keine Fotos vorhanden.");
        return;
    }

    const studio = studios.find(
        s => String(s.id) === String(studioId)
    );

    const studioName = studio
        ? studio.etablissement
        : "Studio";

    const dateien = [];

    for (let i = 0; i < fotos.length; i++) {
        const foto = fotos[i];

        const endung = foto.dateiname.includes(".")
            ? foto.dateiname.split(".").pop()
            : "jpg";

        const dateiname =
            `${studioName.replace(/[^a-zA-Z0-9äöüÄÖÜ_-]/g, "_")}_${i + 1}.${endung}`;

        const datei = new File(
            [foto.bild],
            dateiname,
            { type: foto.typ || "image/jpeg" }
        );

        dateien.push(datei);
    }

    if (
        navigator.canShare &&
        navigator.canShare({ files: dateien })
    ) {
        await navigator.share({
            files: dateien,
            title: `Fotos – ${studioName}`
        });
    } else {
        alert(
            "Das Teilen von Fotos wird auf diesem Gerät leider nicht unterstützt."
        );
    }
}

// ==========================================
// TEIL 2: STARTSEITE UND STUDIOSUCHE
// ==========================================

// Mitarbeiterkürzel einmalig speichern
let mitarbeiter = localStorage.getItem("mitarbeiter");


function startseite() {
    if (!mitarbeiter) {
        app.innerHTML = `
            <section>
                <h2>Willkommen</h2>
                <p>Bitte gib dein Mitarbeiterkürzel ein.</p>

                <form id="mitarbeiterForm">
                    <input
                        id="kuerzel"
                        placeholder="Mitarbeiterkürzel"
                        maxlength="10"
                        required
                    >

                    <button type="submit">Speichern</button>
                </form>
            </section>
        `;

        document.getElementById("mitarbeiterForm")
            .addEventListener("submit", function(e) {
                e.preventDefault();

                mitarbeiter = document.getElementById("kuerzel")
                    .value.trim().toUpperCase();

                if (!mitarbeiter) return;

                localStorage.setItem("mitarbeiter", mitarbeiter);
                startseite();
            });

        return;
    }

    app.innerHTML = `
        <section>
            <h2>Studio-Kontrolle 24</h2>

            <p>
                Mitarbeiter:
                <strong>${sicher(mitarbeiter)}</strong>
            </p>

            <button id="suche" style="margin-bottom: 35px;">
                Studios suchen
            </button>

            <button id="import">
                Excel-Datei importieren
            </button>

            <input
                type="file"
                id="excelDatei"
                accept=".xlsx,.xls"
                style="position: absolute; width: 1px; height: 1px; opacity: 0;"
            >

            <button id="export">
                Kontrollen exportieren
            </button>

            <button id="zusammenfuehren">
                Kontrollen zusammenführen
            </button>
        </section>
    `;

    document.getElementById("suche")
        .addEventListener("click", studiosuche);

    document.getElementById("import")
        .addEventListener("click", excelImportieren);

    document.getElementById("export")
        .addEventListener("click", kontrollenExportieren);

    document.getElementById("zusammenfuehren")
        .addEventListener("click", kontrollenZusammenfuehren);
}


// Studiosuche
function studiosuche() {
    app.innerHTML = `
        <section>
            <h2>Studios suchen</h2>

            <input
                id="suchfeld"
                placeholder="Ort, Adresse oder Studio"
            >

            <div id="suchergebnisse"></div>

            <button id="zurueck">Zurück</button>
        </section>
    `;

    document.getElementById("suchfeld")
        .addEventListener("input", ergebnisse);

    document.getElementById("zurueck")
        .addEventListener("click", startseite);

    ergebnisse();
}


// Suchergebnisse anzeigen
function ergebnisse() {
    const suchfeld = document.getElementById("suchfeld");

    if (!suchfeld) return;

    const suche = suchfeld.value.toLowerCase();

    const treffer = studios.filter(studio =>
        Object.values(studio).some(wert =>
            String(wert).toLowerCase().includes(suche)
        )
    );

    const liste = document.getElementById("suchergebnisse");

    liste.innerHTML = "";

    treffer.forEach(studio => {
        const button = document.createElement("button");

        button.textContent =
            studio.etablissement + " – " + studio.ort;

        button.addEventListener("click", () => {
            studioAnzeigen(studio.id);
        });

        liste.appendChild(button);
    });

    if (treffer.length === 0) {
        liste.textContent = "Keine Studios gefunden.";
    }
}


// Studio und Kontrollhistorie anzeigen
function studioAnzeigen(id) {
    const studio = studios.find(
        s => String(s.id) === String(id)
    );

    if (!studio) {
        alert("Studio nicht gefunden.");
        return;
    }

    const kontrollListe = kontrollHistorie[id] || [];

    const sortiert = [...kontrollListe].sort((a, b) =>
        b.zeitpunkt.localeCompare(a.zeitpunkt)
    );

    app.innerHTML = `
        <section>
            <h2>${sicher(studio.etablissement)}</h2>

            <p><strong>Ort:</strong> ${sicher(studio.ort)}</p>
            <p><strong>Adresse:</strong> ${sicher(studio.adresse)}</p>
            <p><strong>Gebäude:</strong> ${sicher(studio.gebaeude)}</p>
            <p><strong>Kontakt:</strong> ${sicher(studio.kontakt)}</p>
            <p><strong>Bemerkung:</strong> ${sicher(studio.bemerkung)}</p>

            <button id="neueKontrolle">
                Neue Kontrolle erfassen
            </button>

            <button id="zurueck">
                Zurück zur Suche
            </button>

            <h3>Studio-Fotos</h3>

            <input
                type="file"
                id="studioFotoDatei"
                accept="image/*"
                multiple
                style="display:none;"
            >

            <button id="studioFotoHinzufuegen">
                Fotos hinzufügen
            </button>

            <div id="studioFotoListe"></div>

<div style="margin-top: 35px;">
    <button id="berichtErstellenMitFoto">
        Bericht erstellen inkl. Foto
    </button>

    <button id="berichtErstellen">
        Bericht erstellen
    </button>

    <button id="studioFotosTeilen">
        Alle Fotos per E-Mail teilen
    </button>
</div>

            <div style="display:block;">
                <button id="excelKontrollenButton">
                    Bisherige Kontrollen anzeigen
                </button>

                <div
                    id="excelKontrollen"
                    style="display:none; white-space:pre-wrap;"
                ></div>

                <h3>Neu erfasste Kontrollen</h3>

                <div id="historie"></div>
            </div>
        </section>
    `;

    // Bisherige Kontrollen aus der Excel-Datei
    const excelKontrollen =
        document.getElementById("excelKontrollen");

    excelKontrollen.textContent =
        studio.kontrollen ||
        "Keine bisherigen Kontrollen vorhanden.";

    const excelKontrollenButton =
        document.getElementById("excelKontrollenButton");

    excelKontrollenButton.addEventListener("click", () => {
        if (excelKontrollen.style.display === "none") {
            excelKontrollen.style.display = "block";

            excelKontrollenButton.textContent =
                "Bisherige Kontrollen ausblenden";
        } else {
            excelKontrollen.style.display = "none";

            excelKontrollenButton.textContent =
                "Bisherige Kontrollen anzeigen";
        }
    });

    // Neu erfasste Kontrollen anzeigen
    const historie = document.getElementById("historie");

    if (sortiert.length === 0) {
        historie.textContent =
            "Noch keine Kontrollen vorhanden.";
    }

    sortiert.forEach(k => {
        const eintrag = document.createElement("p");

        eintrag.textContent =
            `${k.datum} | ${k.uhrzeit} | ${k.mitarbeiter} | ${k.personen} Personen`;

        historie.appendChild(eintrag);

        const details = document.createElement("p");

        details.textContent = k.feststellungen;

        historie.appendChild(details);
    });

    // Schaltflächen verbinden
    document.getElementById("neueKontrolle")
        .addEventListener("click", () => {
            kontrolleErfassen(id);
        });

document.getElementById("berichtErstellenMitFoto")
    .addEventListener("click", () => {
        pdfBerichtErstellen(id, true);
    });

document.getElementById("berichtErstellen")
    .addEventListener("click", () => {
        pdfBerichtErstellen(id, false);
    });

    document.getElementById("zurueck")
        .addEventListener("click", studiosuche);

    document.getElementById("studioFotosTeilen")
        .addEventListener("click", () => {
            studioFotosTeilen(id);
        });

    // Fotos hinzufügen
    document.getElementById("studioFotoHinzufuegen")
        .addEventListener("click", () => {
            document.getElementById("studioFotoDatei").click();
        });

    // Ausgewählte Fotos speichern
    document.getElementById("studioFotoDatei")
        .addEventListener("change", async function() {
            const dateien = Array.from(this.files);

            try {
                for (const datei of dateien) {
                    await studioFotoSpeichern(id, datei);
                }

                await studioFotosAnzeigen(id);

                alert("Fotos wurden erfolgreich gespeichert.");

            } catch (fehler) {
                alert("Die Fotos konnten nicht gespeichert werden.");
                console.error(fehler);
            }

            this.value = "";
        });

    // Bereits gespeicherte Fotos anzeigen
    studioFotosAnzeigen(id);
}

// ==========================================
// TEIL 3: KONTROLLEN UND PDF-BERICHTE
// ==========================================


// Neue Kontrolle erfassen
function kontrolleErfassen(id) {
    const studio = studios.find(
        s => String(s.id) === String(id)
    );

    if (!studio) {
        alert("Studio nicht gefunden.");
        return;
    }

    const jetzt = new Date();

    const lokal = new Date(
        jetzt.getTime() - jetzt.getTimezoneOffset() * 60000
    ).toISOString().slice(0, 16);

    app.innerHTML = `
        <section>
            <h2>Neue Kontrolle erfassen</h2>

            <h3>${sicher(studio.etablissement)}</h3>

            <p><strong>Ort:</strong> ${sicher(studio.ort)}</p>
            <p><strong>Adresse:</strong> ${sicher(studio.adresse)}</p>

            <form id="kontrollForm">

                <label for="zeitpunkt">Datum und Uhrzeit:</label>
                <input
                    type="datetime-local"
                    id="zeitpunkt"
                    value="${lokal}"
                    required
                >

                <p>
                    <strong>Mitarbeiter:</strong>
                    ${sicher(mitarbeiter)}
                </p>

                <label for="personen">Kontrollierte Personen:</label>
                <input
                    type="number"
                    id="personen"
                    min="0"
                    value="0"
                    required
                >

                <h3>Feststellungen</h3>

                <label>Meldeverstoss:</label>
                <input
                    type="number"
                    class="feststellung"
                    data-name="Meldeverstoss"
                    min="0"
                    value="0"
                >

                <label>Festnahme:</label>
                <input
                    type="number"
                    class="feststellung"
                    data-name="Festnahme"
                    min="0"
                    value="0"
                >

                <label>RIPOL-Ausschreibung:</label>
                <input
                    type="number"
                    class="feststellung"
                    data-name="RIPOL-Ausschreibung"
                    min="0"
                    value="0"
                >

                <label>Bericht allgemein:</label>
                <input
                    type="number"
                    class="feststellung"
                    data-name="Bericht allgemein"
                    min="0"
                    value="0"
                >

                <label>Aufenthaltsnachforschung:</label>
                <input
                    type="number"
                    class="feststellung"
                    data-name="Aufenthaltsnachforschung"
                    min="0"
                    value="0"
                >

                <label for="weitere">
                    Weitere Feststellungen / Bemerkungen:
                </label>

                <textarea
                    id="weitere"
                    rows="4"
                ></textarea>

                <h3>Fotos zur Kontrolle</h3>

                <input
                    type="file"
                    id="kontrollFotos"
                    accept="image/*"
                    multiple
                >

                <button type="submit">
                    Kontrolle speichern
                </button>

                <button type="button" id="abbrechen">
                    Abbrechen
                </button>

            </form>
        </section>
    `;

    document.getElementById("abbrechen")
        .addEventListener("click", () => {
            studioAnzeigen(id);
        });

    document.getElementById("kontrollForm")
        .addEventListener("submit", async function(e) {
            e.preventDefault();

            const zeitpunkt =
                document.getElementById("zeitpunkt").value;

            if (!zeitpunkt) {
                alert("Bitte Datum und Uhrzeit angeben.");
                return;
            }

            const zahlen = [
                ...document.querySelectorAll(".feststellung")
            ];

            const feststellungen = zahlen.map(input =>
                input.dataset.name + ": " + input.value
            ).join(" | ");

            const weitere =
                document.getElementById("weitere").value.trim();

            const k = {
                id: crypto.randomUUID(),
                zeitpunkt,
                datum: zeitpunkt.slice(0, 10),
                uhrzeit: zeitpunkt.slice(11, 16),
                mitarbeiter,
                personen: document.getElementById("personen").value,
                feststellungen,
                weitere,
                exportiert: false
            };

            if (weitere) {
                k.feststellungen += " | Weitere: " + weitere;
            }

            // Ausgewählte Fotos zur Kontrolle speichern
            const fotoDateien = Array.from(
                document.getElementById("kontrollFotos").files
            );

            try {
                for (const datei of fotoDateien) {
                    await studioFotoSpeichern(id, datei, k.id);
                }

            } catch (fehler) {
                alert(
                    "Die Fotos konnten nicht gespeichert werden. " +
                    "Bitte nochmals versuchen."
                );

                console.error(fehler);
                return;
            }

            if (!kontrollHistorie[id]) {
                kontrollHistorie[id] = [];
            }

            kontrollHistorie[id].push(k);

            localStorage.setItem(
                SPEICHER_SCHLUESSEL,
                JSON.stringify(kontrollHistorie)
            );

            studioAnzeigen(id);
        });
}


// ==========================================
// PDF-FUNKTIONEN
// ==========================================


// Foto für die PDF-Erstellung vorbereiten
function fotoAlsDataUrl(blob) {
    return new Promise((resolve, reject) => {
        const leser = new FileReader();

        leser.onload = function() {
            resolve(leser.result);
        };

        leser.onerror = function() {
            reject(leser.error);
        };

        leser.readAsDataURL(blob);
    });
}





// PDF-Bericht für ein Studio erstellen
// mitFotos = true: letzte neu erfasste Kontrolle mit Fotos
// mitFotos = false: Excel-Kontrollen und alle neu erfassten Kontrollen

async function pdfBerichtErstellen(studioId, mitFotos = false) {

    if (!window.jspdf || !window.jspdf.jsPDF) {
        alert("Die PDF-Bibliothek wurde nicht geladen.");
        return;
    }

    const studio = studios.find(
        s => String(s.id) === String(studioId)
    );

    if (!studio) {
        alert("Studio nicht gefunden.");
        return;
    }

    const kontrollen = [
        ...(kontrollHistorie[studioId] || [])
    ].sort((a, b) =>
        String(a.zeitpunkt || "").localeCompare(
            String(b.zeitpunkt || "")
        )
    );

    let ausgewaehlteKontrollen = kontrollen;

    if (mitFotos) {
        if (kontrollen.length === 0) {
            alert("Für dieses Studio gibt es noch keine neu erfasste Kontrolle.");
            return;
        }

        ausgewaehlteKontrollen = [
            kontrollen[kontrollen.length - 1]
        ];
    }

    try {

        const { jsPDF } = window.jspdf;
        const pdf = new jsPDF();

        const seitenBreite =
            pdf.internal.pageSize.getWidth();

        const seitenHoehe =
            pdf.internal.pageSize.getHeight();

        const rand = 20;
        let y = 20;

        function platzPruefen(hoehe) {
            if (y + hoehe > seitenHoehe - 25) {
                pdf.addPage();
                y = 20;
            }
        }

        function textSchreiben(
            text,
            groesse = 10,
            fett = false
        ) {
            pdf.setFont(
                "helvetica",
                fett ? "bold" : "normal"
            );

            pdf.setFontSize(groesse);

            const zeilen = pdf.splitTextToSize(
                String(text || ""),
                seitenBreite - rand * 2
            );

            platzPruefen(zeilen.length * 6 + 4);

            pdf.text(zeilen, rand, y);

            y += zeilen.length * 6 + 4;
        }

        function trennlinie() {
            platzPruefen(12);

            pdf.setDrawColor(180, 180, 180);

            pdf.line(
                rand,
                y,
                seitenBreite - rand,
                y
            );

            y += 8;
        }

        function abschnittTitel(titel) {
            platzPruefen(18);

            y += 4;

            pdf.setFont("helvetica", "bold");
            pdf.setFontSize(13);
            pdf.setTextColor(40, 60, 80);

            pdf.text(titel, rand, y);

            y += 9;

            pdf.setTextColor(0, 0, 0);
        }

        function kontrollKopf(titel) {
            platzPruefen(18);

            y += 3;

            pdf.setFont("helvetica", "bold");
            pdf.setFontSize(11);
            pdf.setTextColor(40, 60, 80);

            pdf.text(titel, rand, y);

            y += 8;

            pdf.setTextColor(0, 0, 0);
        }

        // Fotos für die letzte Kontrolle laden
        let fotos = [];

        if (mitFotos) {
            const alleFotos =
                await studioFotosLaden(studioId);

            const aktuelleKontrolle =
                ausgewaehlteKontrollen[0];

            fotos = alleFotos.filter(
                foto =>
                    String(foto.kontrolleId) ===
                    String(aktuelleKontrolle.id)
            );
        }

        // Kopfbereich
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(19);
        pdf.setTextColor(35, 55, 75);

        pdf.text(
            "STUDIO-KONTROLLBERICHT",
            rand,
            y
        );

        y += 13;

        pdf.setFontSize(15);

        pdf.text(
            String(studio.etablissement || ""),
            rand,
            y
        );

        y += 9;

        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(9);
        pdf.setTextColor(100, 100, 100);

        pdf.text(
            "Berichtsdatum: " +
            new Date().toLocaleDateString("de-CH"),
            rand,
            y
        );

        y += 7;

        pdf.setTextColor(0, 0, 0);

        trennlinie();

        // 1. Studioangaben
        abschnittTitel("1. STUDIOANGABEN");

        textSchreiben("Ort: " + (studio.ort || "-"));
        textSchreiben("Adresse: " + (studio.adresse || "-"));
        textSchreiben("Gebäude: " + (studio.gebaeude || "-"));
        textSchreiben("Kontakt: " + (studio.kontakt || "-"));
        textSchreiben("Bemerkung: " + (studio.bemerkung || "-"));

        trennlinie();

        // 2. Bisherige Excel-Kontrollen
        if (!mitFotos) {

            abschnittTitel("2. BISHERIGE KONTROLLEN – EXCEL");

            const excelText = String(
                studio.kontrollen || ""
            ).trim();

            if (excelText) {

                const zeilen = excelText.split(/\r?\n/);

                for (const zeile of zeilen) {

                    if (!zeile.trim()) {
                        y += 3;
                        continue;
                    }

                    textSchreiben(zeile.trim(), 10);
                }

            } else {

                textSchreiben(
                    "Keine bisherigen Excel-Kontrollen vorhanden."
                );

            }

            trennlinie();
        }

        // 3. Neu erfasste Kontrollen
        abschnittTitel(
            mitFotos
                ? "2. NEUE KONTROLLE"
                : "3. NEU ERFASSTE KONTROLLEN"
        );

        textSchreiben(
            "Anzahl Kontrollen: " +
            ausgewaehlteKontrollen.length
        );

        if (ausgewaehlteKontrollen.length === 0) {

            textSchreiben(
                "Noch keine neu erfassten Kontrollen vorhanden."
            );

        }

        for (
            let index = 0;
            index < ausgewaehlteKontrollen.length;
            index++
        ) {

            const kontrolle =
                ausgewaehlteKontrollen[index];

            y += 4;

            trennlinie();

            kontrollKopf(
                "KONTROLLE " +
                (index + 1) +
                " – " +
                (kontrolle.datum || "") +
                " / " +
                (kontrolle.uhrzeit || "") +
                " Uhr"
            );

            textSchreiben(
                "Mitarbeiter: " +
                (kontrolle.mitarbeiter || "-")
            );

            textSchreiben(
                "Kontrollierte Personen: " +
                (kontrolle.personen || "0")
            );

            const feststellungen = String(
                kontrolle.feststellungen || ""
            )
                .split("|")
                .map(eintrag => eintrag.trim())
                .filter(eintrag => {

                    const treffer = eintrag.match(
                        /:\s*(-?\d+(?:[.,]\d+)?)\s*$/
                    );

                    if (!treffer) {
                        return eintrag !== "";
                    }

                    return Number(
                        treffer[1].replace(",", ".")
                    ) !== 0;
                });

            textSchreiben(
                "Feststellungen",
                10,
                true
            );

            if (feststellungen.length > 0) {

                for (const feststellung of feststellungen) {
                    textSchreiben(feststellung);
                }

            } else {

                textSchreiben("Keine Feststellungen.");

            }

            // Fotos der letzten Kontrolle
            if (mitFotos) {

                const kontrollFotos = fotos.filter(
                    foto =>
                        String(foto.kontrolleId) ===
                        String(kontrolle.id)
                );

                textSchreiben("Kontrollfotos", 10, true);

                if (kontrollFotos.length === 0) {
                    textSchreiben(
                        "Keine Fotos zu dieser Kontrolle vorhanden."
                    );
                }

                for (const foto of kontrollFotos) {

                    try {

                        const dataUrl =
                            await fotoAlsDataUrl(foto.bild);

                        const bildInfo =
                            pdf.getImageProperties(dataUrl);

                        const maxBreite =
                            seitenBreite - rand * 2;

                        const maxHoehe = 110;

                        const faktor = Math.min(
                            maxBreite / bildInfo.width,
                            maxHoehe / bildInfo.height
                        );

                        const bildBreite =
                            bildInfo.width * faktor;

                        const bildHoehe =
                            bildInfo.height * faktor;

                        platzPruefen(bildHoehe + 15);

                        pdf.addImage(
                            dataUrl,
                            undefined,
                            rand,
                            y,
                            bildBreite,
                            bildHoehe
                        );

                        y += bildHoehe + 10;

                    } catch (fotoFehler) {

                        textSchreiben(
                            "Ein Foto konnte nicht eingefügt werden: " +
                            (foto.dateiname || "")
                        );

                    }
                }
            }

            y += 5;
        }

        // Seitenzahlen und Fusszeile
        const seitenAnzahl =
            pdf.internal.getNumberOfPages();

        for (let i = 1; i <= seitenAnzahl; i++) {

            pdf.setPage(i);

            pdf.setFont("helvetica", "normal");
            pdf.setFontSize(8);
            pdf.setTextColor(110, 110, 110);

            pdf.text(
                String(studio.etablissement || ""),
                rand,
                seitenHoehe - 10
            );

            pdf.text(
                "Seite " + i + " von " + seitenAnzahl,
                seitenBreite - rand,
                seitenHoehe - 10,
                { align: "right" }
            );
        }

        // Dateiname
        const sichererName =
            String(studio.etablissement || "Studio").replace(
                /[^a-zA-Z0-9äöüÄÖÜß_-]/g,
                "_"
            );

        const zusatz = mitFotos
            ? "-Aktuelle-Kontrolle-mit-Fotos"
            : "-Alle-Kontrollen";

        const dateiname =
            "Studio-Bericht-" +
            sichererName +
            zusatz +
            ".pdf";

        // PDF für die iPhone-Teilen-Funktion bereitstellen
        const pdfBlob = pdf.output("blob");

        const pdfDatei = new File(
            [pdfBlob],
            dateiname,
            { type: "application/pdf" }
        );

        if (
            navigator.share &&
            navigator.canShare &&
            navigator.canShare({ files: [pdfDatei] })
        ) {

            await navigator.share({
                files: [pdfDatei],
                title: studio.etablissement,
                text: studio.etablissement
            });

        } else {

            pdf.save(dateiname);

            alert(
                "Das direkte Teilen wird auf diesem Gerät nicht unterstützt. " +
                "Das PDF wurde heruntergeladen."
            );
        }

    } catch (fehler) {

        if (fehler.name === "AbortError") {
            return;
        }

        console.error(fehler);

        alert(
            "Der PDF-Bericht konnte nicht erstellt oder geteilt werden."
        );
    }
}






// ==========================================
// TEIL 4: EXCEL-IMPORT
// ==========================================

// Stabile Studio-ID aus den Stammdaten erstellen
function stabileStudioId(tabellenName, studioDaten, vorkommen) {

    function normalisieren(wert) {
        return String(wert || "")
            .normalize("NFC")
            .trim()
            .toLowerCase()
            .replace(/\s+/g, " ");
    }

    const schluessel = [
        tabellenName,
        studioDaten.ort,
        studioDaten.adresse,
        studioDaten.etablissement,
        studioDaten.gebaeude,
        vorkommen
    ].map(normalisieren).join("|");

    // Stabiler Hash
    let hash = 2166136261;

    for (let i = 0; i < schluessel.length; i++) {
        hash ^= schluessel.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }

    return "studio-" + (hash >>> 0).toString(16);
}

function studioIdsFuerImport(
    tabellenName,
    studioDaten,
    zeilenIndex,
    bisherigeEintraege,
    verwendeteIds,
    vorkommen
) {
    function normalisieren(wert) {
        return String(wert || "")
            .normalize("NFC")
            .trim()
            .toLowerCase()
            .replace(/\s+/g, " ");
    }

    const signatur = [
        studioDaten.ort,
        studioDaten.adresse,
        studioDaten.etablissement,
        studioDaten.gebaeude
    ].map(normalisieren).join("|");

    // 1. Versuch: Studio anhand der Stammdaten wiederfinden
    let eintrag = bisherigeEintraege.find(e =>
        e.signatur === signatur &&
        !verwendeteIds.has(e.id)
    );

    // 2. Versuch: Bisherige Zeilenposition verwenden
    if (!eintrag) {
        eintrag = bisherigeEintraege.find(e =>
            e.zeile === zeilenIndex &&
            !verwendeteIds.has(e.id)
        );
    }

    // 3. Versuch: Neue stabile ID erstellen
    const id = eintrag
        ? eintrag.id
        : stabileStudioId(
            tabellenName,
            studioDaten,
            vorkommen
        );

    verwendeteIds.add(id);

    return {
        id: id,
        signatur: signatur,
        zeile: zeilenIndex
    };
}

function excelImportieren() {

    const dateiInput = document.getElementById("excelDatei");

    if (!dateiInput) {
        alert("Das Dateifeld wurde nicht gefunden.");
        return;
    }

    dateiInput.value = "";

    dateiInput.onchange = async function() {

        const datei = dateiInput.files[0];

        if (!datei) {
            alert("Es wurde keine Datei ausgewählt.");
            return;
        }

        const bestaetigt = confirm(
            "Beim Import einer neuen Excel-Datei wird die bisherige " +
            "Kontrollhistorie ersetzt.\n\n" +
            "Möchtest du fortfahren?"
        );

        if (!bestaetigt) {
            return;
        }

        try {

            await fotoDatenbankBereit;

            const arrayBuffer = await datei.arrayBuffer();

            const workbook = XLSX.read(arrayBuffer, {
                type: "array"
            });

            const neueStudios = [];

            const alteStudioIds = JSON.parse(
                localStorage.getItem("studioIdZuordnung") || "{}"
            );

            const neueStudioIds = {};

            const erlaubteTabellen = [
                "Emmenbrücke",
                "Rothenburg"
            ];

            erlaubteTabellen.forEach(tabellenName => {

                const arbeitsblatt =
                    workbook.Sheets[tabellenName];

                if (!arbeitsblatt) {
                    throw new Error(
                        "Das Tabellenblatt " +
                        tabellenName +
                        " fehlt in der Excel-Datei."
                    );
                }

                const zeilen = XLSX.utils.sheet_to_json(
                    arbeitsblatt,
                    {
                        header: 1,
                        defval: "",
                        raw: false
                    }
                );

                const bisherigeEintraege =
                    alteStudioIds[tabellenName] || [];

                const neueEintraege = [];

                const verwendeteIds = new Set();

                const vorkommenZaehler = {};

                // Studiendaten beginnen ab Zeile 4
                for (
                    let index = 3;
                    index < zeilen.length;
                    index++
                ) {

                    const zeile = zeilen[index];

                    if (
                        !zeile ||
                        zeile.every(wert =>
                            String(wert).trim() === ""
                        )
                    ) {
                        continue;
                    }

                    const studioDaten = {

                        ort: String(zeile[0] || "").trim(),
                        adresse: String(zeile[1] || "").trim(),
                        etablissement: String(zeile[2] || "").trim(),
                        gebaeude: String(zeile[3] || "").trim(),
                        kontrollen: String(zeile[4] || "").trim(),
                        kontakt: String(zeile[5] || "").trim(),
                        bemerkung: String(zeile[6] || "").trim()

                    };

                    const schluessel = [
                        studioDaten.ort,
                        studioDaten.adresse,
                        studioDaten.etablissement,
                        studioDaten.gebaeude
                    ].join("|");

                    vorkommenZaehler[schluessel] =
                        (vorkommenZaehler[schluessel] || 0) + 1;

                    const zuordnung = studioIdsFuerImport(
                        tabellenName,
                        studioDaten,
                        index,
                        bisherigeEintraege,
                        verwendeteIds,
                        vorkommenZaehler[schluessel]
                    );

                    studioDaten.id = zuordnung.id;

                    studioDaten.tabellenblatt = tabellenName;

                    neueEintraege.push(zuordnung);

                    // Studio in die neue Gesamtliste aufnehmen
                    neueStudios.push(studioDaten);

                } // Ende der for-Schleife

                // ID-Zuordnungen dieses Tabellenblatts speichern
                neueStudioIds[tabellenName] = neueEintraege;

            }); // Ende der erlaubteTabellen-Schleife

            if (neueStudios.length === 0) {

                alert(
                    "In den Tabellenblättern Emmenbrücke und " +
                    "Rothenburg wurden keine Studios gefunden."
                );

                return;
            }

            // Originaldatei in IndexedDB speichern
            await new Promise((resolve, reject) => {

                const transaktion =
                    fotoDatenbank.transaction(
                        ["excel"],
                        "readwrite"
                    );

                const speicher =
                    transaktion.objectStore("excel");

                speicher.put(
                    {
                        datei: arrayBuffer,
                        name: datei.name,
                        datum: new Date().toISOString()
                    },
                    "original"
                );

                transaktion.oncomplete = resolve;

                transaktion.onerror = () => {
                    reject(transaktion.error);
                };

                transaktion.onabort = () => {
                    reject(transaktion.error);
                };

            });

            // Neue Studiendaten übernehmen
            studios = neueStudios;

            localStorage.setItem(
                "studioIdZuordnung",
                JSON.stringify(neueStudioIds)
            );

            localStorage.setItem(
                "studioStammdaten",
                JSON.stringify(studios)
            );

            // Kontrollhistorie zurücksetzen
            kontrollHistorie = {};

            localStorage.setItem(
                SPEICHER_SCHLUESSEL,
                JSON.stringify(kontrollHistorie)
            );

            // Excel-Daten bereitstellen
            excelArbeitsmappe = workbook;
            excelTabellenName = "Emmenbrücke";
            excelDateiDaten = arrayBuffer;

            alert(
                neueStudios.length +
                " Studios aus Emmenbrücke und Rothenburg " +
                "wurden erfolgreich importiert.\n\n" +
                "Die Studio-IDs wurden zugeordnet."
            );

            startseite();

        } catch (fehler) {

            console.error(
                "Fehler beim Excel-Import:",
                fehler
            );

            alert(
                "Die Excel-Datei konnte nicht importiert werden.\n\n" +
                fehler.message
            );

        }

    };

    dateiInput.click();

}

// ==========================================
// TEIL 5: EXCEL-EXPORT
// ==========================================



function kontrolltextErstellen(k) {
    const datum = new Date(k.zeitpunkt);

    const datumText = datum.toLocaleDateString("de-CH");
    const zeitText = datum.toLocaleTimeString("de-CH", {
        hour: "2-digit",
        minute: "2-digit"
    });

    const teile = [
        datumText,
        `${zeitText} Uhr`,
        k.mitarbeiter
    ];

    // Kontrollierte Personen
    const personen = Number(k.personen || 0);

    if (personen > 0) {
        teile.push(`Kontrollierte Personen: ${personen}`);
    }

    // Die fünf Feststellungen aus dem gespeicherten Text auslesen
    const feststellungsNamen = [
        "Meldeverstoss",
        "Festnahme",
        "RIPOL-Ausschreibung",
        "Bericht allgemein",
        "Aufenthaltsnachforschung"
    ];

    const gespeicherteFeststellungen = String(
        k.feststellungen || ""
    ).split("|");

    gespeicherteFeststellungen.forEach(eintrag => {
        const trenner = eintrag.indexOf(":");

        if (trenner === -1) return;

        const name = eintrag.slice(0, trenner).trim();
        const wert = eintrag.slice(trenner + 1).trim();

        // Nur die gewünschten Feststellungen berücksichtigen
        if (!feststellungsNamen.includes(name)) return;

        const anzahl = Number(wert.replace(",", "."));

        // Nur Werte ungleich 0 exportieren
        if (Number.isFinite(anzahl) && anzahl !== 0) {
            teile.push(`${name}: ${anzahl}`);
        }
    });

    // Weitere Feststellungen / Bemerkungen
    const bemerkungen = String(k.weitere || "").trim();

    if (bemerkungen) {
        teile.push(`Weitere Feststellungen / Bemerkungen: ${bemerkungen}`);
    }

    return teile.filter(Boolean).join(", ");
}


// Exportierte Kontrollen markieren
function exportBestaetigen(exportierteKontrollen) {

    const bestaetigt = confirm(
        "Wurde die Exportdatei erfolgreich gespeichert oder geteilt?\n\n" +
        "Nur wenn du dies bestätigst, werden die Kontrollen als " +
        "exportiert markiert."
    );

    if (!bestaetigt) {
        return;
    }

    exportierteKontrollen.forEach(eintrag => {

        const kontrollen =
            kontrollHistorie[eintrag.studioId] || [];

        const kontrolle = kontrollen.find(
            k => k.id === eintrag.kontrolleId
        );

        if (kontrolle) {
            kontrolle.exportiert = true;
        }
    });

    localStorage.setItem(
        SPEICHER_SCHLUESSEL,
        JSON.stringify(kontrollHistorie)
    );

    alert("Die Kontrollen wurden als exportiert markiert.");
}


// ==========================================
// KONTROLLEN EXPORTIEREN
// ==========================================

async function kontrollenExportieren() {

    try {

        // Benötigte Bibliotheken prüfen
        if (typeof ExcelJS === "undefined") {
            alert("Die ExcelJS-Bibliothek wurde nicht geladen.");
            return;
        }

        if (typeof JSZip === "undefined") {
            alert("Die JSZip-Bibliothek wurde nicht geladen.");
            return;
        }

        await fotoDatenbankBereit;

        // Nur noch nicht exportierte Kontrollen auswählen
        const exportierteKontrollen = [];

        Object.keys(kontrollHistorie).forEach(studioId => {

            const kontrollen = kontrollHistorie[studioId] || [];

            kontrollen.forEach(k => {

                if (!k.exportiert) {
                    exportierteKontrollen.push({
                        studioId: studioId,
                        kontrolle: k
                    });
                }

            });
        });

        // Kontrollen nach Datum und Uhrzeit sortieren
        // Die ältesten Kontrollen zuerst
        exportierteKontrollen.sort((a, b) => {
            const zeitA = String(a.kontrolle.zeitpunkt || "");
            const zeitB = String(b.kontrolle.zeitpunkt || "");

            return zeitA.localeCompare(zeitB);
        });

        if (exportierteKontrollen.length === 0) {
            alert("Es gibt keine neuen Kontrollen zum Exportieren.");
            return;
        }

        // Excel-Arbeitsmappe erstellen
        const workbook = new ExcelJS.Workbook();

        const sheet = workbook.addWorksheet("Kontroll-Export");

        sheet.addRow([
            "Studio-ID",
            "Ort",
            "Adresse",
            "Etablissement",
            "Gebäude",
            "Datum",
            "Kontrolle"
        ]);

        // Verstecktes Tabellenblatt mit den Kontroll-IDs
        const idSheet = workbook.addWorksheet("_KontrollIDs");

        idSheet.state = "veryHidden";

        idSheet.addRow([
            "Kontroll-ID",
            "Studio-ID"
        ]);

        const zip = new JSZip();

        const manifest = {
            erstellt: new Date().toISOString(),
            anzahlKontrollen: exportierteKontrollen.length,
            kontrollen: []
        };

        // Kontrollen und Fotos verarbeiten
        for (const eintrag of exportierteKontrollen) {

            const studio = studios.find(
                s => String(s.id) === String(eintrag.studioId)
            );

            if (!studio) {
                console.warn(
                    "Studio nicht gefunden:",
                    eintrag.studioId
                );
                continue;
            }

            const k = eintrag.kontrolle;

            const kontrolltext = kontrolltextErstellen(k);

            // Excel-Zeile erstellen
            sheet.addRow([
                String(studio.id),
                studio.ort || "",
                studio.adresse || "",
                studio.etablissement || "",
                studio.gebaeude || "",
                k.datum || "",
                kontrolltext
            ]);

            // Zugehörige Kontroll-ID speichern
            idSheet.addRow([
                k.id,
                String(studio.id)
            ]);

            manifest.kontrollen.push({
                kontrollId: k.id,
                studioId: String(studio.id),
                datum: k.datum,
                uhrzeit: k.uhrzeit
            });

            // Fotos dieser Kontrolle hinzufügen
            const fotos = await studioFotosLaden(studio.id);

            const kontrollFotos = fotos.filter(
                foto =>
                    String(foto.kontrolleId) === String(k.id)
            );

            for (let i = 0; i < kontrollFotos.length; i++) {

                const foto = kontrollFotos[i];

                const endung = foto.dateiname.includes(".")
                    ? foto.dateiname.split(".").pop()
                    : "jpg";

                const dateiname =
                    "fotos/" +
                    String(studio.id) +
                    "_" +
                    String(k.id) +
                    "_" +
                    (i + 1) +
                    "." +
                    endung;

                zip.file(dateiname, foto.bild);

            }
        }

        if (manifest.kontrollen.length === 0) {
            alert("Es konnten keine gültigen Kontrollen exportiert werden.");
            return;
        }

        // Spaltenbreiten einstellen
        sheet.columns = [
            { width: 25 },
            { width: 20 },
            { width: 30 },
            { width: 30 },
            { width: 20 },
            { width: 15 },
            { width: 100 }
        ];

        // Kopfzeile formatieren
        sheet.getRow(1).font = { bold: true };

        // Excel-Datei erstellen
        const excelBuffer = await workbook.xlsx.writeBuffer();

        zip.file("Kontroll-Export.xlsx", excelBuffer);

        // Manifest hinzufügen
        zip.file(
            "manifest.json",
            JSON.stringify(manifest, null, 2)
        );

        // ZIP-Datei erstellen
        const zipBlob = await zip.generateAsync({
            type: "blob",
            compression: "DEFLATE",
            compressionOptions: {
                level: 6
            }
        });

        const dateiname =
            "Kontroll-Export-" +
            new Date().toISOString().slice(0, 10) +
            ".zip";

        const zipDatei = new File(
            [zipBlob],
            dateiname,
            { type: "application/zip" }
        );

        // Auf dem iPhone teilen
        if (
            navigator.share &&
            navigator.canShare &&
            navigator.canShare({ files: [zipDatei] })
        ) {

            await navigator.share({
                files: [zipDatei],
                title: "Kontroll-Export",
                text: "Exportierte Studiokontrollen"
            });

        } else {

            // Rückfall: ZIP herunterladen
            const url = URL.createObjectURL(zipBlob);

            const link = document.createElement("a");
            link.href = url;
            link.download = dateiname;

            document.body.appendChild(link);
            link.click();
            link.remove();

            setTimeout(() => {
                URL.revokeObjectURL(url);
            }, 2000);

        }

        // Kontrollen nach erfolgreichem Teilen/Download markieren
        exportBestaetigen(
            exportierteKontrollen
                .filter(eintrag =>
                    studios.some(
                        s => String(s.id) === String(eintrag.studioId)
                    )
                )
                .map(eintrag => ({
                    studioId: eintrag.studioId,
                    kontrolleId: eintrag.kontrolle.id
                }))
        );

    } catch (fehler) {

        if (fehler.name === "AbortError") {
            return;
        }

        console.error(
            "Fehler beim Kontrollen-Export:",
            fehler
        );

        alert(
            "Die Kontrollen konnten nicht exportiert werden.\n\n" +
            fehler.message
        );
    }
}

// ==========================================
// TEIL 6: ZUSAMMENFÜHREN UND APP-START
// ==========================================


// HTML-Sonderzeichen sicher darstellen
function sicher(text) {
    return String(text ?? "").replace(/[&<>"']/g, zeichen => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[zeichen]);
}


// ==========================================
// KONTROLLEN ZUSAMMENFÜHREN
// ==========================================

async function kontrollenZusammenfuehren() {

    if (typeof ExcelJS === "undefined") {
        alert("Die ExcelJS-Bibliothek wurde nicht geladen.");
        return;
    }

    if (typeof JSZip === "undefined") {
        alert("Die JSZip-Bibliothek wurde nicht geladen.");
        return;
    }

    if (window.showOpenFilePicker) {
        try {
            const handles = await window.showOpenFilePicker({
                multiple: true,
                types: [{
                    description: "Excel- und Exportdateien",
                    accept: {
                        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [".xlsx"],
                        "application/zip": [".zip"]
                    }
                }]
            });

            if (handles.length !== 2) {
                alert("Bitte genau zwei Dateien auswählen.");
                return;
            }

            const dateien = await Promise.all(
                handles.map(async handle => ({
                    name: handle.name,
                    file: await handle.getFile(),
                    handle
                }))
            );

            await kontrollenZusammenfuehrenMitDateien(dateien);
            return;

        } catch (fehler) {
            if (fehler.name === "AbortError") return;

            alert("Dateiauswahl fehlgeschlagen:\n" + fehler.message);
            return;
        }
    }

    const dateiInput = document.createElement("input");

    dateiInput.type = "file";
    dateiInput.accept = ".xlsx,.zip";
    dateiInput.multiple = true;
    dateiInput.style.display = "none";

    document.body.appendChild(dateiInput);

    dateiInput.addEventListener("change", async function() {

        const dateien = Array.from(dateiInput.files || []);
        dateiInput.remove();

        if (dateien.length !== 2) {
            alert("Bitte genau zwei Dateien auswählen.");
            return;
        }

        await kontrollenZusammenfuehrenMitDateien(
            dateien.map(file => ({
                name: file.name,
                file,
                handle: null
            }))
        );

    }, { once: true });

    dateiInput.click();
}

async function kontrollenZusammenfuehrenMitDateien(dateien) {

    const masterDateien = dateien.filter(
        datei => !datei.name.toLowerCase().includes("export")
    );

    const exportDateien = dateien.filter(
        datei => datei.name.toLowerCase().includes("export")
    );

    if (masterDateien.length !== 1 || exportDateien.length !== 1) {
        alert(
            "Bitte wähle genau eine Masterdatei und eine Exportdatei aus."
        );
        return;
    }

    if (typeof ExcelJS === "undefined" || typeof JSZip === "undefined") {
        alert("ExcelJS oder JSZip wurde nicht geladen.");
        return;
    }

    const masterDatei = masterDateien[0];
    const exportDatei = exportDateien[0];

    if (!confirm(
        "Die Masterdatei wird aktualisiert:\n\n" +
        masterDatei.name + "\n\n" +
        "Die neuesten Kontrollen werden innerhalb der Zellen " +
        "in Spalte E zuoberst eingefügt.\n\n" +
        "Möchtest du fortfahren?"
    )) {
        return;
    }

    try {

        // Masterdatei öffnen
        const master = new ExcelJS.Workbook();

        await master.xlsx.load(
            await masterDatei.file.arrayBuffer()
        );

        // Exportdatei öffnen: ZIP oder direktes XLSX
        let exportBuffer;

        if (exportDatei.name.toLowerCase().endsWith(".zip")) {

            const zip = await JSZip.loadAsync(
                await exportDatei.file.arrayBuffer()
            );

            const excelDatei = zip.file("Kontroll-Export.xlsx");

            if (!excelDatei) {
                throw new Error(
                    "In der ZIP-Datei fehlt Kontroll-Export.xlsx."
                );
            }

            exportBuffer = await excelDatei.async("arraybuffer");

        } else {

            exportBuffer = await exportDatei.file.arrayBuffer();

        }

        const exportWorkbook = new ExcelJS.Workbook();

        await exportWorkbook.xlsx.load(exportBuffer);

        const exportSheet =
            exportWorkbook.getWorksheet("Kontroll-Export");

        const exportIDs =
            exportWorkbook.getWorksheet("_KontrollIDs");

        if (!exportSheet || !exportIDs) {
            throw new Error(
                "Die Exportdatei enthält nicht die benötigten Tabellenblätter."
            );
        }

        // Versteckte Tabelle für bereits importierte Kontrollen
        let masterIDs = master.getWorksheet("_KontrollIDs");

        if (!masterIDs) {
            masterIDs = master.addWorksheet("_KontrollIDs");
            masterIDs.state = "veryHidden";

            masterIDs.addRow([
                "Kontroll-ID",
                "Studio-ID"
            ]);
        }

        const vorhandeneIDs = new Set();

        masterIDs.eachRow((row, nummer) => {
            if (nummer === 1) return;

            const id = row.getCell(1).value;

            if (id) {
                vorhandeneIDs.add(String(id));
            }
        });

        let uebernommen = 0;
        let bereitsVorhanden = 0;
        let nichtGefunden = 0;
        let mehrdeutig = 0;
        let fehlerhafteExportzeilen = 0;

        function zellenText(wert) {

            if (wert === null || wert === undefined) {
                return "";
            }

            if (typeof wert === "object") {

                if (wert.text) {
                    return String(wert.text);
                }

                if (Array.isArray(wert.richText)) {
                    return wert.richText
                        .map(t => t.text || "")
                        .join("");
                }

                if (wert.result !== undefined) {
                    return String(wert.result);
                }
            }

            return String(wert);
        }

// Exportzeilen in der ursprünglichen Reihenfolge verarbeiten
// Die ältesten Kontrollen kommen zuerst.
exportSheet.eachRow((exportRow, rowNumber) => {

    if (rowNumber === 1) return;

            if (rowNumber === 1) return;

            const exportStudioId =
                zellenText(exportRow.getCell(1).value).trim();

            const ort =
                zellenText(exportRow.getCell(2).value).trim();

            const adresse =
                zellenText(exportRow.getCell(3).value).trim();

            const etablissement =
                zellenText(exportRow.getCell(4).value).trim();

            const kontrolle =
                zellenText(exportRow.getCell(7).value).trim();

            if (!kontrolle) return;

            const idZeile = exportIDs.getRow(rowNumber);

            const kontrollID =
                zellenText(idZeile.getCell(1).value).trim();

            const idStudioId =
                zellenText(idZeile.getCell(2).value).trim();

            if (
                !kontrollID ||
                !exportStudioId ||
                idStudioId !== exportStudioId
            ) {
                fehlerhafteExportzeilen++;
                return;
            }

            // Doppelte Kontrollen verhindern
            if (vorhandeneIDs.has(kontrollID)) {
                bereitsVorhanden++;
                return;
            }

            // Passendes Studio in der Masterdatei suchen
            const treffer = [];

            ["Emmenbrücke", "Rothenburg"].forEach(tabellenName => {

                const sheet = master.getWorksheet(tabellenName);

                if (!sheet) return;

                sheet.eachRow((row, nummer) => {

                    if (nummer < 4) return;

                    const masterOrt =
                        zellenText(row.getCell(1).value).trim();

                    const masterAdresse =
                        zellenText(row.getCell(2).value).trim();

                    const masterEtablissement =
                        zellenText(row.getCell(3).value).trim();

                    if (
                        masterOrt === ort &&
                        masterAdresse === adresse &&
                        masterEtablissement === etablissement
                    ) {
                        treffer.push(row);
                    }

                });

            });

            if (treffer.length === 0) {
                nichtGefunden++;
                return;
            }

            if (treffer.length > 1) {
                mehrdeutig++;
                return;
            }

            // NEUE KONTROLLE IN SPALTE E ZUOBERST EINFÜGEN
            const zielZelle = treffer[0].getCell(5);

            const bisherigerText =
                zellenText(zielZelle.value).trim();

            zielZelle.value = bisherigerText
                ? kontrolle + "\n\n" + bisherigerText
                : kontrolle;

            // Zeilenumbrüche in Excel sichtbar machen
            zielZelle.alignment = {
                ...zielZelle.alignment,
                wrapText: true,
                vertical: "top"
            };

            // Import-ID speichern
            masterIDs.addRow([
                kontrollID,
                exportStudioId
            ]);

            vorhandeneIDs.add(kontrollID);
            uebernommen++;

        });

        if (uebernommen === 0) {

            alert(
                "Es wurden keine neuen Kontrollen übernommen.\n\n" +
                "Bereits vorhanden: " + bereitsVorhanden + "\n" +
                "Studio nicht gefunden: " + nichtGefunden + "\n" +
                "Mehrdeutige Zuordnung: " + mehrdeutig + "\n" +
                "Fehlerhafte Exportzeilen: " + fehlerhafteExportzeilen
            );

            return;
        }

        // Aktualisierte Masterdatei erstellen
        const buffer = await master.xlsx.writeBuffer();

        const blob = new Blob(
            [buffer],
            {
                type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            }
        );

        if (masterDatei.handle) {

            const schreibvorgang =
                await masterDatei.handle.createWritable();

            await schreibvorgang.write(blob);
            await schreibvorgang.close();

        } else {

            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");

            link.href = url;
            link.download = masterDatei.name;

            document.body.appendChild(link);
            link.click();
            link.remove();

            setTimeout(() => URL.revokeObjectURL(url), 2000);

        }

        alert(
            "Die Masterdatei wurde erfolgreich aktualisiert!\n\n" +
            "Neu übernommen: " + uebernommen + "\n" +
            "Bereits vorhanden: " + bereitsVorhanden + "\n" +
            "Studio nicht gefunden: " + nichtGefunden + "\n" +
            "Mehrdeutige Zuordnung: " + mehrdeutig + "\n" +
            "Fehlerhafte Exportzeilen: " + fehlerhafteExportzeilen +
            "\n\nDie neuesten Kontrollen stehen jetzt in Spalte E zuoberst."
        );

    } catch (fehler) {

        console.error("Fehler beim Zusammenführen:", fehler);

        alert(
            "Die Kontrollen konnten nicht zusammengeführt werden:\n\n" +
            fehler.message
        );
    }
}

// ==========================================
// GESPEICHERTE EXCEL-DATEI WIEDERHERSTELLEN
// ==========================================

async function excelWiederherstellen() {
    await fotoDatenbankBereit;

    try {

        const gespeicherteDatei = await new Promise(
            (resolve, reject) => {

                const transaktion =
                    fotoDatenbank.transaction(["excel"], "readonly");

                const speicher =
                    transaktion.objectStore("excel");

                const anfrage = speicher.get("original");

                anfrage.onsuccess = () => resolve(anfrage.result);
                anfrage.onerror = () => reject(anfrage.error);
            }
        );

        if (gespeicherteDatei && gespeicherteDatei.datei) {

            excelDateiDaten = gespeicherteDatei.datei;

            const workbook = XLSX.read(
                excelDateiDaten,
                { type: "array" }
            );

            excelArbeitsmappe = workbook;
            excelTabellenName = workbook.SheetNames[0];
        }

    } catch (fehler) {

        console.error(
            "Die gespeicherte Excel-Datei konnte nicht geladen werden:",
            fehler
        );
    }

    startseite();
}


// ==========================================
// APP STARTEN
// ==========================================

excelWiederherstellen();

