// eslint.config.js
module.exports = [
  {
    ignores: [".next/**", "node_modules/**", "public/**"],
  },
  {
    rules: {
      "no-unused-vars": "warn",
      "no-undef": "warn",
    },
  },
];
