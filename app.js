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
            <h2>Studio-Kontrolle 14</h2>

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

  const personen = Number(k.personen || 0);
  if (personen > 0) {
    teile.push(`Kontrollierte Personen: ${personen}`);
  }

  const feststellungen = [
    ["Meldeverstoss", k.meldeverstoss],
    ["Festnahme", k.festnahme],
    ["RIPOL-Ausschreibung", k.ripol],
    ["Bericht allgemein", k.bericht],
    ["Aufenthaltsnachforschung", k.aufenthaltsnachforschung]
  ];

  feststellungen.forEach(([name, wert]) => {
    const anzahl = Number(wert || 0);
    if (anzahl > 0) {
      teile.push(`${name}: ${anzahl}`);
    }
  });

  const bemerkungen = (k.bemerkungen || "").trim();
  if (bemerkungen) {
    teile.push(`Weitere Bemerkungen: ${bemerkungen}`);
  }

  return teile.filter(Boolean).join(", ");
}




// Kontrollen als ZIP-Datei exportieren
async function kontrollenExportieren() {

    const auswahl = [];

    Object.keys(kontrollHistorie).forEach(studioId => {

        const studio = studios.find(
            s => String(s.id) === String(studioId)
        );

        if (!studio) {
            return;
        }

        const kontrollen = kontrollHistorie[studioId] || [];

        kontrollen.forEach(k => {

            if (!k.exportiert) {
                auswahl.push({
                    studioId,
                    studio,
                    kontrolle: k
                });
            }
        });
    });

    if (auswahl.length === 0) {
        alert("Es gibt keine neuen Kontrollen zum Exportieren.");
        return;
    }

    const bestaetigt = confirm(
        auswahl.length +
        " neue Kontrollen werden exportiert.\n\n" +
        "Die zugehörigen Fotos werden ebenfalls eingepackt.\n\n" +
        "Möchtest du fortfahren?"
    );

    if (!bestaetigt) {
        return;
    }

    if (typeof ExcelJS === "undefined") {
        alert("Die ExcelJS-Bibliothek wurde nicht geladen.");
        return;
    }

    if (typeof JSZip === "undefined") {
        alert("Die JSZip-Bibliothek wurde nicht geladen.");
        return;
    }

    try {

        await fotoDatenbankBereit;

        // ZIP-Datei vorbereiten
        const zip = new JSZip();

        // Excel-Arbeitsmappe erstellen
        const workbook = new ExcelJS.Workbook();

        const worksheet = workbook.addWorksheet("Kontroll-Export");

        worksheet.columns = [
            { header: "Studio-ID", key: "studioId", width: 22 },
            { header: "Ort", key: "ort", width: 20 },
            { header: "Adresse", key: "adresse", width: 28 },
            { header: "Etablissement", key: "etablissement", width: 28 },
            { header: "Gebäude", key: "gebaeude", width: 20 },
            { header: "Kontakt", key: "kontakt", width: 25 },
            { header: "Kontrolle", key: "kontrolle", width: 70 }
        ];

        worksheet.getRow(1).font = {
            bold: true
        };

        const idsWorksheet = workbook.addWorksheet("_KontrollIDs");

        idsWorksheet.state = "veryHidden";

        idsWorksheet.columns = [
            { header: "Kontroll-ID", key: "id", width: 40 },
            { header: "Studio-ID", key: "studioId", width: 30 }
        ];

        // Manifest-Daten vorbereiten
        const manifest = {
            version: 1,
            exportDatum: new Date().toISOString(),
            kontrollen: [],
            fotos: []
        };

        const kontrollIds = new Set();

        // Kontrollen in Excel übernehmen
        for (const eintrag of auswahl) {

            const studio = eintrag.studio;
            const k = eintrag.kontrolle;

            worksheet.addRow({
                studioId: studio.id,
                ort: studio.ort || "",
                adresse: studio.adresse || "",
                etablissement: studio.etablissement || "",
                gebaeude: studio.gebaeude || "",
                kontakt: studio.kontakt || "",
                kontrolle: kontrolltextErstellen(k)
            });

            idsWorksheet.addRow({
                id: k.id,
                studioId: studio.id
            });

            kontrollIds.add(String(k.id));

            manifest.kontrollen.push({
                kontrollId: k.id,
                studioId: studio.id,
                datum: k.datum || "",
                uhrzeit: k.uhrzeit || ""
            });
        }

        worksheet.eachRow((row, rowNumber) => {

            if (rowNumber > 1) {
                row.alignment = {
                    vertical: "top",
                    wrapText: true
                };
            }
        });

        // Excel-Datei in ZIP einfügen
        const excelBuffer = await workbook.xlsx.writeBuffer();

        zip.file(
            "Kontroll-Export.xlsx",
            excelBuffer
        );

        // Fotos sammeln
        let fotoNummer = 0;

        const bearbeiteteStudios = new Set();

        for (const eintrag of auswahl) {

            const studioId = eintrag.studioId;

            // Jedes Studio nur einmal laden
            if (bearbeiteteStudios.has(String(studioId))) {
                continue;
            }

            bearbeiteteStudios.add(String(studioId));

            const fotos = await studioFotosLaden(studioId);

            for (const foto of fotos) {

                // Nur Kontrollfotos der neuen Kontrollen
                // und allgemeine Studiofotos übernehmen
                const istStudiofoto = foto.kontrolleId == null;

                const istKontrollfoto =
                    foto.kontrolleId != null &&
                    kontrollIds.has(String(foto.kontrolleId));

                if (!istStudiofoto && !istKontrollfoto) {
                    continue;
                }

                if (!foto.bild) {
                    continue;
                }

                fotoNummer++;

                // Dateinamen bereinigen
                let endung = "jpg";

                const originalName = String(
                    foto.dateiname || ""
                );

                const treffer = originalName.match(/\.([a-z0-9]+)$/i);

                if (treffer) {
                    endung = treffer[1].toLowerCase();
                } else if (foto.typ && foto.typ.includes("png")) {
                    endung = "png";
                } else if (foto.typ && foto.typ.includes("webp")) {
                    endung = "webp";
                }

                const fotoPfad =
                    "fotos/foto_" +
                    String(fotoNummer).padStart(4, "0") +
                    "." +
                    endung;

                // Foto in ZIP speichern
                zip.file(
                    fotoPfad,
                    foto.bild
                );

                // Foto-Zuordnung im Manifest speichern
                manifest.fotos.push({
                    datei: fotoPfad,
                    studioId: studioId,
                    kontrolleId: foto.kontrolleId || null,
                    originalDateiname: originalName,
                    typ: foto.typ || ""
                });
            }
        }

        // Manifest in ZIP speichern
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

        const datum = new Date().toISOString().slice(0, 10);

        const dateiname =
            "Studio-Export-" + datum + ".zip";

        const zipDatei = new File(
            [zipBlob],
            dateiname,
            {
                type: "application/zip"
            }
        );

        // ZIP-Datei teilen oder herunterladen
        if (
            navigator.canShare &&
            navigator.canShare({ files: [zipDatei] })
        ) {

            await navigator.share({
                files: [zipDatei],
                title: "Studio-Kontroll-Export"
            });

        } else {

            const url = URL.createObjectURL(zipBlob);

            const link = document.createElement("a");

            link.href = url;
            link.download = dateiname;

            document.body.appendChild(link);
            link.click();
            link.remove();

            setTimeout(() => {
                URL.revokeObjectURL(url);
            }, 1000);
        }

        // Erst nach erfolgreichem Teilen oder Download
        // die Kontrollen als exportiert markieren
        exportBestaetigen(
            auswahl.map(eintrag => ({
                studioId: eintrag.studioId,
                kontrolleId: eintrag.kontrolle.id
            }))
        );

        alert(
            "Der ZIP-Export wurde erstellt.\n\n" +
            "Kontrollen: " + auswahl.length + "\n" +
            "Fotos: " + fotoNummer + "\n\n" +
            "Die Exportdatei heisst:\n" + dateiname
        );

    } catch (fehler) {

        console.error(
            "Fehler beim ZIP-Export:",
            fehler
        );

        alert(
            "Der ZIP-Export konnte nicht abgeschlossen werden.\n\n" +
            fehler.message
        );
    }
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
    // Bevorzugt den direkten Dateizugriff (Chrome / Edge am Computer).
    // Die Dateiauswahl wird unmittelbar durch den Button-Klick geöffnet.
    if (window.showOpenFilePicker) {
        try {
            const handles = await window.showOpenFilePicker({
                multiple: true,
                types: [{
                    description: "Excel-Arbeitsmappen",
                    accept: {
                        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [".xlsx"]
                    }
                }]
            });

            if (!handles || handles.length !== 2) {
                alert(
                    "Bitte genau zwei Dateien auswählen: " +
                    "die Masterdatei und den Kontroll-Export."
                );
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
            if (fehler && fehler.name === "AbortError") return;

            console.error("Dateiauswahl fehlgeschlagen:", fehler);
            alert(
                "Die Dateien konnten nicht geöffnet werden.\n\n" +
                (fehler.message || fehler)
            );
            return;
        }
    }

    // Rückfall für Browser ohne direkten Schreibzugriff (z.B. Safari/iPhone).
    const dateiInput = document.createElement("input");
    dateiInput.type = "file";
    dateiInput.accept = ".xlsx";
    dateiInput.multiple = true;
    dateiInput.style.display = "none";

    document.body.appendChild(dateiInput);

    dateiInput.addEventListener("change", async function() {
        const dateien = Array.from(dateiInput.files || []);

        dateiInput.remove();

        if (dateien.length !== 2) {
            alert(
                "Bitte genau zwei Dateien auswählen: " +
                "die Masterdatei und den Kontroll-Export."
            );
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

    if (
        masterDateien.length !== 1 ||
        exportDateien.length !== 1
    ) {
        alert(
            "Die Dateien konnten nicht eindeutig zugeordnet werden.\n\n" +
            "Bitte wähle eine Masterdatei (Dateiname ohne «Export») " +
            "und eine Exportdatei (Dateiname mit «Export») aus."
        );
        return;
    }

    if (typeof ExcelJS === "undefined") {
        alert("Die ExcelJS-Bibliothek wurde nicht geladen.");
        return;
    }

    const masterDatei = masterDateien[0];
    const exportDatei = exportDateien[0];

    const bestaetigt = confirm(
        "Die ausgewählte Masterdatei wird aktualisiert:\n\n" +
        "Masterdatei: " + masterDatei.name + "\n" +
        "Kontroll-Export: " + exportDatei.name + "\n\n" +
        "Die neuen Kontrollen werden in die Masterdatei übernommen. " +
        "Der Dateiname bleibt unverändert.\n\n" +
        "Möchtest du fortfahren?"
    );

    if (!bestaetigt) return;

    try {
        const master = new ExcelJS.Workbook();
        const exportWorkbook = new ExcelJS.Workbook();

        await master.xlsx.load(await masterDatei.file.arrayBuffer());
        await exportWorkbook.xlsx.load(await exportDatei.file.arrayBuffer());

        const exportSheet =
            exportWorkbook.getWorksheet("Kontroll-Export");

        const exportIDs =
            exportWorkbook.getWorksheet("_KontrollIDs");

        if (!exportSheet || !exportIDs) {
            throw new Error(
                "In der Exportdatei fehlt das Tabellenblatt " +
                "«Kontroll-Export» oder «_KontrollIDs». " +
                "Bitte erstelle den Export erneut mit der App."
            );
        }

        let masterIDs = master.getWorksheet("_KontrollIDs");

        if (!masterIDs) {
            masterIDs = master.addWorksheet("_KontrollIDs");
            masterIDs.state = "veryHidden";
            masterIDs.columns = [
                { header: "Kontroll-ID", key: "id", width: 40 },
                { header: "Studio-ID", key: "studioId", width: 30 }
            ];
        }

        const vorhandeneIDs = new Set();

        masterIDs.eachRow((row, rowNumber) => {
            if (rowNumber === 1) return;

            const id = row.getCell(1).value;
            if (id) vorhandeneIDs.add(String(id));
        });

        let uebernommen = 0;
        let bereitsVorhanden = 0;
        let nichtGefunden = 0;
        let mehrdeutig = 0;
        let fehlerhafteExportzeilen = 0;

        function zellenText(wert) {
            if (wert === null || wert === undefined) return "";

            if (typeof wert === "object") {
                if (wert.text) return String(wert.text);
                if (Array.isArray(wert.richText)) {
                    return wert.richText.map(t => t.text || "").join("");
                }
                if (wert.result !== undefined) return String(wert.result);
            }

            return String(wert);
        }

        // Exportzeilen und ID-Zeilen sind beim App-Export zeilengleich.
        exportSheet.eachRow((exportRow, rowNumber) => {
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

            if (vorhandeneIDs.has(kontrollID)) {
                bereitsVorhanden++;
                return;
            }

            // Studio anhand aller drei Stammdaten eindeutig zuordnen.
            const treffer = [];

            master.eachSheet(sheet => {
                if (sheet.name === "_KontrollIDs") return;

                sheet.eachRow((row, nummer) => {
                    if (nummer === 1) return;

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

            // Bei doppelten Stammdatensätzen nicht auf Verdacht schreiben.
            if (treffer.length > 1) {
                mehrdeutig++;
                return;
            }

            const zielZeile = treffer[0];
            const bisherigerText =
                zellenText(zielZeile.getCell(5).value).trim();

            zielZeile.getCell(5).value = bisherigerText
                ? bisherigerText + "\n\n" + kontrolle
                : kontrolle;

            masterIDs.addRow([kontrollID, exportStudioId]);
            vorhandeneIDs.add(kontrollID);
            uebernommen++;
        });

        if (uebernommen === 0) {
            alert(
                "Es wurden keine neuen Kontrollen übernommen.\n\n" +
                "Bereits vorhanden: " + bereitsVorhanden + "\n" +
                "Studio nicht gefunden: " + nichtGefunden + "\n" +
                "Mehrdeutige Studio-Zuordnung: " + mehrdeutig + "\n" +
                "Fehlerhafte Exportzeilen: " + fehlerhafteExportzeilen
            );
            return;
        }

        const buffer = await master.xlsx.writeBuffer();

        const blob = new Blob(
            [buffer],
            {
                type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            }
        );

        if (masterDatei.handle) {
            // Direkt in genau die ausgewählte Masterdatei schreiben.
            const schreibvorgang =
                await masterDatei.handle.createWritable();

            await schreibvorgang.write(blob);
            await schreibvorgang.close();

            alert(
                "Die ausgewählte Masterdatei wurde aktualisiert.\n\n" +
                "Datei: " + masterDatei.name + "\n" +
                "Neu übernommen: " + uebernommen + "\n" +
                "Bereits vorhanden: " + bereitsVorhanden + "\n" +
                "Studio nicht gefunden: " + nichtGefunden + "\n" +
                "Mehrdeutige Studio-Zuordnung: " + mehrdeutig + "\n" +
                "Fehlerhafte Exportzeilen: " + fehlerhafteExportzeilen
            );

        } else {
            // Browser ohne Dateischreibzugriff: Download mit Originalnamen.
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");

            link.href = url;
            link.download = masterDatei.name;

            document.body.appendChild(link);
            link.click();
            link.remove();

            setTimeout(() => URL.revokeObjectURL(url), 1000);

            alert(
                "Die aktualisierte Masterdatei wurde zum Download bereitgestellt.\n\n" +
                "Dateiname: " + masterDatei.name + "\n\n" +
                "Hinweis: Dieser Browser kann die vorhandene Datei nicht " +
                "direkt überschreiben. Falls er einen neuen Dateinamen " +
                "vorschlägt, wähle beim Speichern den ursprünglichen " +
                "Speicherort und bestätige das Ersetzen.\n\n" +
                "Neu übernommen: " + uebernommen + "\n" +
                "Bereits vorhanden: " + bereitsVorhanden + "\n" +
                "Studio nicht gefunden: " + nichtGefunden + "\n" +
                "Mehrdeutige Studio-Zuordnung: " + mehrdeutig + "\n" +
                "Fehlerhafte Exportzeilen: " + fehlerhafteExportzeilen
            );
        }

    } catch (fehler) {
        console.error("Fehler beim Zusammenführen:", fehler);

        alert(
            "Fehler beim Zusammenführen oder Speichern:\n\n" +
            (fehler.message || fehler) +
            "\n\nDie Masterdatei wurde möglicherweise nicht aktualisiert."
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

