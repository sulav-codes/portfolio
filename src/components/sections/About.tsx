"use client";

import { useEffect, useRef } from "react";
import { motion } from "framer-motion";
import {
  LuCamera,
  LuMusic,
  LuFilm,
  LuRocket,
} from "react-icons/lu";
import { ImWondering } from "react-icons/im";

const interests = [
  {
    icon: LuMusic,
    label: "Music",
    color: "text-pink-500",
    gradient: "from-pink-500 to-rose-500",
  },
  {
    icon: LuCamera,
    label: "Photography",
    color: "text-green-500",
    gradient: "from-green-500 to-emerald-500",
  },
  {
    icon: LuFilm,
    label: "Movies",
    color: "text-purple-500",
    gradient: "from-purple-500 to-pink-500",
  },
  {
    icon: LuRocket,
    label: "Space",
    color: "text-blue-500",
    gradient: "from-blue-500 to-cyan-500",
  },
  {
    icon: ImWondering,
    label: "Wondering",
    color: "text-orange-500",
    gradient: "from-orange-500 to-amber-500",
  },
];

const skills = [
  {
    category: "Frontend",
    items: ["React", "Next.js", "TypeScript", "Tailwind CSS", "Three.js"],
  },
  {
    category: "Backend",
    items: [
      "Node.js",
      "Express",
      "Django",
      "MySQL",
      "MongoDB",
      "PostgreSQL",
      "RESTful APIs",
    ],
  },
  { category: "Tools", items: ["Git", "Postman", "VS Code", "Figma", "Linux"] },
];

const skillCardVariants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.05 } },
};

const skillChipVariants = {
  hidden: { opacity: 0, scale: 0.8, y: 20 },
  visible: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: {
      type: "spring" as const,
      stiffness: 200,
      damping: 20,
      // A spring would overshoot and make the chip flicker as it fades in.
      opacity: { duration: 0.3, ease: "easeOut" as const },
    },
  },
};

export function About() {
  const spotifyPlaylistUrl =
    "https://open.spotify.com/playlist/2QIJzGympUS3x9xJwLNrj8?si=afa93f40b0fd43ce";
  const musicClickCountRef = useRef(0);
  const musicClickTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (musicClickTimerRef.current) {
        clearTimeout(musicClickTimerRef.current);
      }
    };
  }, []);

  const handleInterestClick = (label: string) => {
    if (label !== "Music") return;

    musicClickCountRef.current += 1;

    if (musicClickTimerRef.current) {
      clearTimeout(musicClickTimerRef.current);
    }

    if (musicClickCountRef.current === 3) {
      window.open(spotifyPlaylistUrl, "_blank", "noopener,noreferrer");
      musicClickCountRef.current = 0;
      musicClickTimerRef.current = null;
      return;
    }

    musicClickTimerRef.current = setTimeout(() => {
      musicClickCountRef.current = 0;
      musicClickTimerRef.current = null;
    }, 550);
  };

  return (
    <section
      id="about"
      className="relative py-16 sm:py-20 lg:py-24 px-4 sm:px-6 overflow-hidden"
    >
      {/* Section ambient orbs */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div
          className="ambient-orb"
          style={{
            width: "400px",
            height: "400px",
            background: "var(--orb-3)",
            top: "10%",
            right: "-80px",
            animation: "orb-drift-2 20s ease-in-out infinite",
          }}
        />
        <div
          className="ambient-orb"
          style={{
            width: "350px",
            height: "350px",
            background: "var(--orb-4)",
            bottom: "5%",
            left: "-60px",
            animation: "orb-drift-1 24s ease-in-out infinite",
          }}
        />
      </div>
      <div className="container mx-auto max-w-6xl">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="text-center mb-12 sm:mb-16"
        >
          <h2 className="text-3xl sm:text-4xl md:text-5xl font-bold mb-4">
            About Me
          </h2>
          <p className="text-sm sm:text-base md:text-lg text-muted-foreground leading-relaxed text-center">
            Wazzzzzuppppppp!!!
          </p>
          <motion.div
            className="w-16 sm:w-20 h-1 bg-linear-to-r from-primary to-primary/50 mx-auto rounded-full"
            initial={{ width: 0 }}
            whileInView={{ width: "5rem" }}
            viewport={{ once: true }}
            transition={{ duration: 0.8, delay: 0.2 }}
          />
        </motion.div>

        {/* Description */}
        <div className="max-w-3xl mx-auto mb-12 sm:mb-16">
          <p className="text-sm sm:text-base md:text-lg text-muted-foreground leading-relaxed text-center mb-4 sm:mb-6">
            I&#39;m just a guy who loves building, fixing and exploring stuffs.
            I like to keep things simple and organized. I&#39;m excited to
            continue learning and growing as a developer, and to contribute to
            projects that make a positive impact.
          </p>
          <p className="text-sm sm:text-base md:text-lg text-muted-foreground leading-relaxed text-center">
            Other than coding stuffs, I&#39;m into music, movies,
            photography, or random deep dives into ideas that don&#39;t have
            immediate answers. I don&#39;t like staying on the surface of
            anything for too long. I&#39;m still figuring things out, building,
            experimenting, and improving as I go. <br /> That&#39;s kind of the
            whole point!!!
          </p>
        </div>

        {/* Skills Section */}
        <div className="mb-12 sm:mb-16">
          <h3 className="text-xl sm:text-2xl font-semibold text-center mb-6 sm:mb-8">
            Tech Stack
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
            {skills.map((skill) => (
              <motion.div
                key={skill.category}
                whileHover={{ scale: 1.03, y: -5 }}
                variants={skillCardVariants}
                initial="hidden"
                whileInView="visible"
                viewport={{ once: true }}
                className="glass glass-interactive tech-stack-card rounded-2xl p-4 sm:p-6 group"
              >
                <motion.h4
                  className="text-base sm:text-lg font-semibold mb-3 sm:mb-4 text-primary"
                  whileHover={{ scale: 1.05 }}
                  transition={{ type: "spring", stiffness: 300 }}
                >
                  {skill.category}
                </motion.h4>
                <div className="flex flex-wrap gap-2">
                  {skill.items.map((item) => (
                    <motion.span
                      key={item}
                      variants={skillChipVariants}
                      className="tech-skill-chip text-xs sm:text-sm px-2 sm:px-3 py-1 glass-badge rounded-full hover:border-primary/50 hover:bg-primary/10 transition-colors cursor-default"
                    >
                      {item}
                    </motion.span>
                  ))}
                </div>
              </motion.div>
            ))}
          </div>
        </div>

        {/* Interests */}
        <motion.div
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6, delay: 0.4 }}
        >
          <h3 className="text-xl sm:text-2xl font-semibold text-center mb-6 sm:mb-8">
            Beyond Code
          </h3>
          <div className="flex flex-wrap justify-center gap-3 sm:gap-4 max-w-2xl mx-auto">
            {interests.map((interest, index) => (
              <motion.div
                key={interest.label}
                initial={{ opacity: 0, scale: 0.8, y: 20 }}
                whileInView={{ opacity: 1, scale: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{
                  duration: 0.4,
                  delay: 0.05 * index,
                  type: "spring",
                  stiffness: 200,
                }}
                whileHover={{ scale: 1.1, y: -3 }}
                whileTap={{ scale: 0.95 }}
                className="group"
              >
                <div
                  onClick={() => handleInterestClick(interest.label)}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-full glass-badge hover:border-primary/50 transition-all cursor-pointer"
                >
                  <motion.div
                    whileHover={{ rotate: 360 }}
                    transition={{ duration: 0.5 }}
                  >
                    <interest.icon
                      className={`h-4 w-4 sm:h-5 sm:w-5 ${interest.color}`}
                    />
                  </motion.div>
                  <span className="text-sm sm:text-base font-medium">
                    {interest.label}
                  </span>
                </div>
              </motion.div>
            ))}
          </div>
        </motion.div>
      </div>
    </section>
  );
}
