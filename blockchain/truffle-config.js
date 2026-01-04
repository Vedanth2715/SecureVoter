/**
 * Truffle configuration file for SecureVoter blockchain
 */

module.exports = {
  networks: {
    development: {
      host: "127.0.0.1",
      port: 8545, // Updated to match Ganache port in run-system-modern.sh
      network_id: 1337, // Match Ganache network ID
      gas: 6721975,
      gasPrice: 20000000000,
      confirmations: 0,
      timeoutBlocks: 50,
      skipDryRun: true
    },
    // For production, add configurations for testnets or mainnets
    // ropsten: {
    //   provider: () => new HDWalletProvider(mnemonic, `https://ropsten.infura.io/v3/${infuraKey}`),
    //   network_id: 3,
    //   gas: 5500000,
    //   confirmations: 2,
    //   timeoutBlocks: 200,
    //   skipDryRun: true
    // },
  },

  // Configure your compilers
  compilers: {
    solc: {
      version: "0.8.17", // Fetch exact version from solc-bin
      settings: {
        optimizer: {
          enabled: true,
          runs: 200
        },
      }
    }
  },

  // Directories to store artifacts and contracts
  contracts_directory: "./contracts",
  contracts_build_directory: "./build/contracts",
  migrations_directory: "./migrations",
};