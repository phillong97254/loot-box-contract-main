import { HardhatRuntimeEnvironment } from "hardhat/types";
import { DeployFunction } from "hardhat-deploy/types";
import { ethers } from "hardhat";

const func: DeployFunction = async function (hre: HardhatRuntimeEnvironment) {
    const { deployments, getNamedAccounts } = hre;
    const { deploy } = deployments;
    const { deployer } = await getNamedAccounts();
    const nonce = await ethers.provider.getTransactionCount(deployer);

    console.log("Deploying Sell NFT contract...");
    console.log("Deployer address:", deployer);

    const sellNftDeployment = await deploy("SellNFT", {
        contract: "contracts/v0/core/SellNFT.sol:SellNFT",
        from: deployer,
        nonce,
        args: [
            "0x784332E88e783620E3c0dB286DdF8e4302692979",
            "0x85d8dcbAdfF0B78DA3775b1191c829C84b093678",
            ethers.parseEther("0.001"),
            ethers.parseEther("1000"),
            "0x984B92D841DB6201E3819fFAaBDeF021F805c34d",
            [60, 85, 97, 100],
            100,
        ],
        gasLimit: 10_000_000,
        log: true,
        waitConfirmations: 5,
    });

    console.log(`Sell NFT contract deployed to: ${sellNftDeployment.address}`);
    console.log(`Transaction hash: ${sellNftDeployment.transactionHash}`);
    console.log(`Gas used: ${sellNftDeployment.receipt?.gasUsed}`);

    // Verify deployment
    const sellNFTContract = await ethers.getContractAt("SellNFT", sellNftDeployment.address);
    console.log("Verifying deployment...");
    console.log("NFT:", await sellNFTContract.nft());
    console.log("Treasury:", await sellNFTContract.treasury());
    console.log("Price BNB:", await sellNFTContract.priceBNB());
    console.log("Price Token:", await sellNFTContract.priceToken());
    console.log("Token:", await sellNFTContract.token());
    console.log("Rarity Rates:", await sellNFTContract.rarityRates(1));
    console.log("Max Rarity Rate:", await sellNFTContract.maxRarityRate());
};

func.tags = ["sell-nft"];
func.dependencies = ["nft", "token"];
export default func;