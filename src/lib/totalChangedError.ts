/** The store refused the order because its total is not the one on screen (for example a fresh courier quote).
 *  Nothing was created or charged; the page shows the new total and asks first. */
export class TotalChangedError extends Error {
  actualTotal: number;
  constructor(message: string, actualTotal: number) {
    super(message);
    this.name = "TotalChangedError";
    this.actualTotal = actualTotal;
  }
}

