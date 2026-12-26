import figlet from "figlet";
const fonts = ["Future Smooth", "miniwi", "Coder Mini", "Small Block"];
const out = {};
for (const f of fonts) {
  out[f] = ["flowscripter", "Flowscripter", "FLOWSCRIPTER"].map((t) =>
    figlet.textSync(t, { font: f }),
  );
}
console.log(JSON.stringify(out));
