import {
  CONTRACT_ADDRESS,
  json,
  parseBody,
  validateText,
  validateRequest,
  getReadContract
} from "./_shared.mjs";

export default async function handler(request, context, dependencies = {}) {
  const rejected = validateRequest(request, context);
  if (rejected) return rejected;

  try {
    const body = await parseBody(request);
    const getContract = dependencies.getReadContract || getReadContract;
    const { provider, contract } = await getContract();

    if (body.action === "health") {
      const code = await provider.getCode(CONTRACT_ADDRESS);

      if (code === "0x") {
        return json(503, {
          error: "No contract was found at the configured Sepolia address."
        });
      }

      return json(200, {
        success: true,
        connected: true,
        chainId: "11155111"
      });
    }

    const batchId = validateText(body.batchId, "Batch ID", 80);

    const [batch, transfers, nonce] = await Promise.all([
      contract.getBatch(batchId),
      contract.getTransferHistory(batchId),
      contract.transferNonces(batchId)
    ]);

    if (!batch.exists) {
      return json(404, {
        error: "No batch with that ID was found on Sepolia."
      });
    }

    return json(200, {
      success: true,
      batch: {
        productName: batch.productName,
        origin: batch.origin,
        currentLocation: batch.currentLocation,
        status: batch.status,
        currentCustodian: batch.currentCustodian,
        createdAt: batch.createdAt.toString(),
        exists: batch.exists
      },
      transfers: transfers.map(transfer => ({
        fromLocation: transfer.fromLocation,
        toLocation: transfer.toLocation,
        status: transfer.status,
        timestamp: transfer.timestamp.toString(),
        operatorId: transfer.operatorId,
        fromCustodian: transfer.fromCustodian,
        toCustodian: transfer.toCustodian
      })),
      nonce: nonce.toString()
    });
  } catch (error) {
    const message = String(error?.message || error || "");

    if (/must be a string|required|characters or fewer/i.test(message)) {
      return json(400, { error: message });
    }

    console.error("read-batch failed:", message);

    return json(503, {
      error: "Could not read the Tracknyll contract on Sepolia. Check the backend RPC configuration."
    });
  }
}
