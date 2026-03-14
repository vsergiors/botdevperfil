
const { Client, GatewayIntentBits, EmbedBuilder, Collection } = require("discord.js");
const sqlite3 = require("sqlite3").verbose();
const express = require("express");
require("dotenv").config();

const TOKEN = process.env.DISCORD_TOKEN;
const PORT = process.env.PORT || 10000;

// --- Servidor web para Render ---
const app = express();
app.get("/", (req, res) => res.send("Bot activo"));
app.listen(PORT, () => console.log(`Web server activo en puerto ${PORT}`));

// --- Bot Discord ---
const client = new Client({
    intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent]
});

// --- SQLite ---
const db = new sqlite3.Database("./devprofiles.db");
db.serialize(() => {
    db.run(`
    CREATE TABLE IF NOT EXISTS perfiles (
        user_id TEXT PRIMARY KEY,
        lenguajes TEXT,
        github TEXT,
        proyectos INTEGER
    )
    `);
});

// --- Funciones auxiliares ---
function getNivel(proyectos) {
    if (proyectos <= 3) return "🟢 Beginner";
    else if (proyectos <= 10) return "🟡 Intermediate";
    else return "🔴 Advanced";
}

function getUser(userId) {
    return new Promise((resolve, reject) => {
        db.get("SELECT * FROM perfiles WHERE user_id=?", [userId], (err, row) => {
            if (err) reject(err);
            else resolve(row);
        });
    });
}

function createUser(userId) {
    return new Promise((resolve, reject) => {
        db.run(
            "INSERT OR IGNORE INTO perfiles (user_id, lenguajes, github, proyectos) VALUES (?, ?, ?, ?)",
            [userId, "", "", 0],
            function (err) {
                if (err) reject(err);
                else resolve();
            }
        );
    });
}

// --- Comandos ---
client.on("ready", async () => {
    console.log(`Bot listo como ${client.user.tag}`);

    const data = [
        {
            name: "perfil",
            description: "Ver tu perfil dev"
        },
        {
            name: "addlenguaje",
            description: "Añadir lenguaje a tu perfil",
            options: [
                {
                    name: "lenguaje",
                    type: 3, // STRING
                    description: "Lenguaje a añadir",
                    required: true
                }
            ]
        },
        {
            name: "rankingdev",
            description: "Ranking de devs"
        }
    ];

    const guilds = client.guilds.cache.map(g => g.id);
    for (const guildId of guilds) {
        const guild = await client.guilds.fetch(guildId);
        await guild.commands.set(data);
    }
});

// --- Interacciones ---
client.on("interactionCreate", async (interaction) => {
    if (!interaction.isChatInputCommand()) return;

    const userId = interaction.user.id;
    await createUser(userId);
    let data = await getUser(userId);

    if (interaction.commandName === "perfil") {
        const lenguajes = data.lenguajes || "No definido";
        const github = data.github || "No definido";
        const proyectos = data.proyectos || 0;

        const embed = new EmbedBuilder()
            .setTitle(`👨‍💻 Perfil de ${interaction.user.username}`)
            .addFields(
                { name: "💻 Lenguajes", value: lenguajes, inline: false },
                { name: "🔗 GitHub", value: github, inline: false },
                { name: "📦 Proyectos", value: proyectos.toString(), inline: true },
                { name: "⭐ Nivel", value: getNivel(proyectos), inline: true }
            )
            .setThumbnail(interaction.user.displayAvatarURL())
            .setColor(0x2b2d31);

        await interaction.reply({ embeds: [embed] });
    }

    if (interaction.commandName === "addlenguaje") {
        const lenguaje = interaction.options.getString("lenguaje");
        const lenguajes = data.lenguajes ? data.lenguajes.split(", ") : [];

        if (lenguajes.includes(lenguaje)) {
            return interaction.reply("Ese lenguaje ya lo tienes.");
        }

        lenguajes.push(lenguaje);

        db.run("UPDATE perfiles SET lenguajes=? WHERE user_id=?", [lenguajes.join(", "), userId]);
        await interaction.reply(`✅ Lenguaje **${lenguaje}** añadido`);
    }

    if (interaction.commandName === "rankingdev") {
        db.all("SELECT user_id, proyectos FROM perfiles ORDER BY proyectos DESC LIMIT 10", async (err, rows) => {
            if (err) return console.error(err);

            let texto = "";
            for (let i = 0; i < rows.length; i++) {
                const user = await client.users.fetch(rows[i].user_id);
                texto += `${i + 1}. ${user.username} — ${rows[i].proyectos} proyectos\n`;
            }

            const embed = new EmbedBuilder()
                .setTitle("🏆 Ranking Developers")
                .setDescription(texto || "No hay datos")
                .setColor(0xf1c40f);

            await interaction.reply({ embeds: [embed] });
        });
    }
});

client.login(TOKEN);
