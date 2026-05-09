const BOARD_SIZE = 8;
const FILE_LABELS = ["a", "b", "c", "d", "e", "f", "g", "h"];
const RANK_LABELS = ["8", "7", "6", "5", "4", "3", "2", "1"];
const PIECE_SYMBOLS = {
  white: {
    king: "♔",
    queen: "♕",
    rook: "♖",
    bishop: "♗",
    knight: "♘",
    pawn: "♙"
  },
  black: {
    king: "♚",
    queen: "♛",
    rook: "♜",
    bishop: "♝",
    knight: "♞",
    pawn: "♟"
  }
};

const boardElement = document.getElementById("board");
const turnDisplay = document.getElementById("turnDisplay");
const stateDisplay = document.getElementById("stateDisplay");
const messageDisplay = document.getElementById("messageDisplay");
const whiteCapturesElement = document.getElementById("whiteCaptures");
const blackCapturesElement = document.getElementById("blackCaptures");
const restartButton = document.getElementById("restartButton");

let board = [];
let currentTurn = "white";
let selectedSquare = null;
let validMoves = [];
let lastMove = null;
let gameOver = false;
let statusMessage = "Select a piece to begin.";
let capturedByWhite = [];
let capturedByBlack = [];

function createPiece(type, color) {
  return {
    type,
    color,
    hasMoved: false
  };
}

function createInitialBoard() {
  const backRank = ["rook", "knight", "bishop", "queen", "king", "bishop", "knight", "rook"];
  const newBoard = Array.from({ length: BOARD_SIZE }, () => Array(BOARD_SIZE).fill(null));

  for (let column = 0; column < BOARD_SIZE; column += 1) {
    newBoard[0][column] = createPiece(backRank[column], "black");
    newBoard[1][column] = createPiece("pawn", "black");
    newBoard[6][column] = createPiece("pawn", "white");
    newBoard[7][column] = createPiece(backRank[column], "white");
  }

  return newBoard;
}

function initializeLabels() {
  const topFiles = document.getElementById("topFiles");
  const bottomFiles = document.getElementById("bottomFiles");
  const leftRanks = document.getElementById("leftRanks");
  const rightRanks = document.getElementById("rightRanks");

  topFiles.innerHTML = "";
  bottomFiles.innerHTML = "";
  leftRanks.innerHTML = "";
  rightRanks.innerHTML = "";

  FILE_LABELS.forEach((label) => {
    const top = document.createElement("span");
    const bottom = document.createElement("span");
    top.textContent = label;
    bottom.textContent = label;
    topFiles.appendChild(top);
    bottomFiles.appendChild(bottom);
  });

  RANK_LABELS.forEach((label) => {
    const left = document.createElement("span");
    const right = document.createElement("span");
    left.textContent = label;
    right.textContent = label;
    leftRanks.appendChild(left);
    rightRanks.appendChild(right);
  });
}

function isInsideBoard(row, column) {
  return row >= 0 && row < BOARD_SIZE && column >= 0 && column < BOARD_SIZE;
}

function cloneBoard(sourceBoard) {
  return sourceBoard.map((row) =>
    row.map((piece) => (piece ? { ...piece } : null))
  );
}

function findPieceCoordinates(targetPiece, sourceBoard) {
  for (let row = 0; row < BOARD_SIZE; row += 1) {
    for (let column = 0; column < BOARD_SIZE; column += 1) {
      if (sourceBoard[row][column] === targetPiece) {
        return { row, column };
      }
    }
  }

  return null;
}

function getOpponentColor(color) {
  return color === "white" ? "black" : "white";
}

function findKingPosition(color, sourceBoard) {
  for (let row = 0; row < BOARD_SIZE; row += 1) {
    for (let column = 0; column < BOARD_SIZE; column += 1) {
      const piece = sourceBoard[row][column];
      if (piece && piece.type === "king" && piece.color === color) {
        return { row, column };
      }
    }
  }

  return null;
}

function simulateMove(sourceBoard, from, move) {
  const nextBoard = cloneBoard(sourceBoard);
  const piece = nextBoard[from.row][from.column];
  const capturedPiece = nextBoard[move.row][move.column];

  nextBoard[from.row][from.column] = null;

  if (move.special === "castle") {
    const rookFromColumn = move.rookFromColumn;
    const rookToColumn = move.rookToColumn;
    const rook = nextBoard[from.row][rookFromColumn];

    nextBoard[from.row][rookFromColumn] = null;
    nextBoard[from.row][rookToColumn] = {
      ...rook,
      hasMoved: true
    };
  }

  nextBoard[move.row][move.column] = {
    ...piece,
    hasMoved: true,
    type: move.promoteTo ?? piece.type
  };

  return {
    board: nextBoard,
    capturedPiece
  };
}

function addSlidingMoves(piece, row, column, sourceBoard, deltas, moves) {
  deltas.forEach(([rowDelta, columnDelta]) => {
    let nextRow = row + rowDelta;
    let nextColumn = column + columnDelta;

    while (isInsideBoard(nextRow, nextColumn)) {
      const targetPiece = sourceBoard[nextRow][nextColumn];
      if (!targetPiece) {
        moves.push({ row: nextRow, column: nextColumn });
      } else {
        if (targetPiece.color !== piece.color) {
          moves.push({ row: nextRow, column: nextColumn });
        }
        break;
      }

      nextRow += rowDelta;
      nextColumn += columnDelta;
    }
  });
}

function isSquareAttacked(targetRow, targetColumn, attackingColor, sourceBoard) {
  for (let row = 0; row < BOARD_SIZE; row += 1) {
    for (let column = 0; column < BOARD_SIZE; column += 1) {
      const piece = sourceBoard[row][column];
      if (!piece || piece.color !== attackingColor) {
        continue;
      }

      const attackMoves = getPseudoLegalMoves(piece, row, column, sourceBoard, {
        forAttack: true,
        includeCastling: false
      });

      if (attackMoves.some((move) => move.row === targetRow && move.column === targetColumn)) {
        return true;
      }
    }
  }

  return false;
}

function canCastle(piece, row, column, sourceBoard, side) {
  if (piece.hasMoved || piece.type !== "king") {
    return false;
  }

  if (isKingInCheck(piece.color, sourceBoard)) {
    return false;
  }

  const rookColumn = side === "kingside" ? 7 : 0;
  const direction = side === "kingside" ? 1 : -1;
  const rook = sourceBoard[row][rookColumn];

  if (!rook || rook.type !== "rook" || rook.color !== piece.color || rook.hasMoved) {
    return false;
  }

  for (let nextColumn = column + direction; nextColumn !== rookColumn; nextColumn += direction) {
    if (sourceBoard[row][nextColumn]) {
      return false;
    }
  }

  for (let step = 1; step <= 2; step += 1) {
    const checkColumn = column + direction * step;
    if (isSquareAttacked(row, checkColumn, getOpponentColor(piece.color), sourceBoard)) {
      return false;
    }
  }

  return true;
}

function getPseudoLegalMoves(piece, row, column, sourceBoard, options = {}) {
  const { forAttack = false, includeCastling = true } = options;
  const moves = [];

  switch (piece.type) {
    case "pawn": {
      const direction = piece.color === "white" ? -1 : 1;
      const startRow = piece.color === "white" ? 6 : 1;
      const oneStepRow = row + direction;

      if (forAttack) {
        [-1, 1].forEach((columnOffset) => {
          const attackColumn = column + columnOffset;
          if (isInsideBoard(oneStepRow, attackColumn)) {
            moves.push({ row: oneStepRow, column: attackColumn });
          }
        });
        break;
      }

      if (isInsideBoard(oneStepRow, column) && !sourceBoard[oneStepRow][column]) {
        moves.push({
          row: oneStepRow,
          column,
          promoteTo: oneStepRow === 0 || oneStepRow === 7 ? "queen" : null
        });

        const twoStepRow = row + direction * 2;
        if (row === startRow && !sourceBoard[twoStepRow][column]) {
          moves.push({ row: twoStepRow, column });
        }
      }

      [-1, 1].forEach((columnOffset) => {
        const targetRow = row + direction;
        const targetColumn = column + columnOffset;
        if (!isInsideBoard(targetRow, targetColumn)) {
          return;
        }

        const targetPiece = sourceBoard[targetRow][targetColumn];
        if (targetPiece && targetPiece.color !== piece.color) {
          moves.push({
            row: targetRow,
            column: targetColumn,
            promoteTo: targetRow === 0 || targetRow === 7 ? "queen" : null
          });
        }
      });
      break;
    }

    case "rook":
      addSlidingMoves(piece, row, column, sourceBoard, [[1, 0], [-1, 0], [0, 1], [0, -1]], moves);
      break;

    case "bishop":
      addSlidingMoves(piece, row, column, sourceBoard, [[1, 1], [1, -1], [-1, 1], [-1, -1]], moves);
      break;

    case "queen":
      addSlidingMoves(
        piece,
        row,
        column,
        sourceBoard,
        [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]],
        moves
      );
      break;

    case "knight": {
      const knightMoves = [
        [-2, -1], [-2, 1], [-1, -2], [-1, 2],
        [1, -2], [1, 2], [2, -1], [2, 1]
      ];

      knightMoves.forEach(([rowDelta, columnDelta]) => {
        const targetRow = row + rowDelta;
        const targetColumn = column + columnDelta;
        if (!isInsideBoard(targetRow, targetColumn)) {
          return;
        }

        const targetPiece = sourceBoard[targetRow][targetColumn];
        if (!targetPiece || targetPiece.color !== piece.color) {
          moves.push({ row: targetRow, column: targetColumn });
        }
      });
      break;
    }

    case "king": {
      for (let rowDelta = -1; rowDelta <= 1; rowDelta += 1) {
        for (let columnDelta = -1; columnDelta <= 1; columnDelta += 1) {
          if (rowDelta === 0 && columnDelta === 0) {
            continue;
          }

          const targetRow = row + rowDelta;
          const targetColumn = column + columnDelta;
          if (!isInsideBoard(targetRow, targetColumn)) {
            continue;
          }

          const targetPiece = sourceBoard[targetRow][targetColumn];
          if (!targetPiece || targetPiece.color !== piece.color) {
            moves.push({ row: targetRow, column: targetColumn });
          }
        }
      }

      if (!forAttack && includeCastling) {
        if (canCastle(piece, row, column, sourceBoard, "kingside")) {
          moves.push({
            row,
            column: column + 2,
            special: "castle",
            rookFromColumn: 7,
            rookToColumn: column + 1
          });
        }

        if (canCastle(piece, row, column, sourceBoard, "queenside")) {
          moves.push({
            row,
            column: column - 2,
            special: "castle",
            rookFromColumn: 0,
            rookToColumn: column - 1
          });
        }
      }
      break;
    }

    default:
      break;
  }

  return moves;
}

function getValidMoves(piece, sourceBoard) {
  const coordinates = findPieceCoordinates(piece, sourceBoard);
  if (!coordinates) {
    return [];
  }

  const pseudoMoves = getPseudoLegalMoves(piece, coordinates.row, coordinates.column, sourceBoard);

  return pseudoMoves.filter((move) => {
    const simulation = simulateMove(sourceBoard, coordinates, move);
    return !isKingInCheck(piece.color, simulation.board);
  });
}

function isKingInCheck(color, sourceBoard) {
  const kingPosition = findKingPosition(color, sourceBoard);
  if (!kingPosition) {
    return false;
  }

  return isSquareAttacked(
    kingPosition.row,
    kingPosition.column,
    getOpponentColor(color),
    sourceBoard
  );
}

function hasAnyLegalMove(color, sourceBoard) {
  for (let row = 0; row < BOARD_SIZE; row += 1) {
    for (let column = 0; column < BOARD_SIZE; column += 1) {
      const piece = sourceBoard[row][column];
      if (!piece || piece.color !== color) {
        continue;
      }

      if (getValidMoves(piece, sourceBoard).length > 0) {
        return true;
      }
    }
  }

  return false;
}

function isCheckmate(color) {
  return isKingInCheck(color, board) && !hasAnyLegalMove(color, board);
}

function isStalemate(color, sourceBoard) {
  return !isKingInCheck(color, sourceBoard) && !hasAnyLegalMove(color, sourceBoard);
}

function formatColor(color) {
  return color.charAt(0).toUpperCase() + color.slice(1);
}

function getMoveByCoordinates(row, column) {
  return validMoves.find((move) => move.row === row && move.column === column) || null;
}

function updateCapturedDisplays() {
  whiteCapturesElement.textContent = capturedByWhite.length
    ? capturedByWhite.map((piece) => PIECE_SYMBOLS[piece.color][piece.type]).join(" ")
    : "None";
  blackCapturesElement.textContent = capturedByBlack.length
    ? capturedByBlack.map((piece) => PIECE_SYMBOLS[piece.color][piece.type]).join(" ")
    : "None";
}

function updateStatusDisplays() {
  const turnLabel = formatColor(currentTurn);
  turnDisplay.textContent = gameOver ? "Game Over" : turnLabel;
  stateDisplay.textContent = gameOver ? statusMessage : `${turnLabel} to move`;
  messageDisplay.textContent = statusMessage;
}

function renderBoard() {
  boardElement.innerHTML = "";

  for (let row = 0; row < BOARD_SIZE; row += 1) {
    for (let column = 0; column < BOARD_SIZE; column += 1) {
      const square = document.createElement("button");
      const piece = board[row][column];
      const isLight = (row + column) % 2 === 0;
      const moveHere = getMoveByCoordinates(row, column);
      const isLastMoveSquare = lastMove &&
        ((lastMove.from.row === row && lastMove.from.column === column) ||
         (lastMove.to.row === row && lastMove.to.column === column));

      square.type = "button";
      square.className = `square ${isLight ? "light" : "dark"}`;
      square.dataset.row = String(row);
      square.dataset.column = String(column);
      square.setAttribute("aria-label", `${FILE_LABELS[column]}${8 - row}`);

      if (selectedSquare && selectedSquare.row === row && selectedSquare.column === column) {
        square.classList.add("selected");
      }

      if (moveHere) {
        square.classList.add(piece ? "capture" : "valid");
      }

      if (isLastMoveSquare) {
        square.classList.add("last-move");
      }

      if (piece) {
        const pieceElement = document.createElement("span");
        pieceElement.className = `piece ${piece.color}`;
        pieceElement.textContent = PIECE_SYMBOLS[piece.color][piece.type];
        pieceElement.setAttribute("aria-hidden", "true");
        square.appendChild(pieceElement);
        square.title = `${formatColor(piece.color)} ${piece.type}`;
      }

      square.addEventListener("click", () => handleSquareClick(row, column));
      boardElement.appendChild(square);
    }
  }

  updateStatusDisplays();
  updateCapturedDisplays();
}

function clearSelection() {
  selectedSquare = null;
  validMoves = [];
}

function evaluateGameState(nextTurn) {
  const inCheck = isKingInCheck(nextTurn, board);

  if (isCheckmate(nextTurn)) {
    gameOver = true;
    statusMessage = `Checkmate. ${formatColor(getOpponentColor(nextTurn))} wins.`;
    return;
  }

  if (isStalemate(nextTurn, board)) {
    gameOver = true;
    statusMessage = "Stalemate. The game is a draw.";
    return;
  }

  statusMessage = inCheck
    ? `${formatColor(nextTurn)} is in check.`
    : `${formatColor(nextTurn)} to move.`;
}

function makeMove(from, move) {
  const movingPiece = board[from.row][from.column];
  const simulation = simulateMove(board, from, move);

  board = simulation.board;
  lastMove = {
    from,
    to: { row: move.row, column: move.column }
  };

  if (simulation.capturedPiece) {
    if (movingPiece.color === "white") {
      capturedByWhite.push(simulation.capturedPiece);
    } else {
      capturedByBlack.push(simulation.capturedPiece);
    }
  }

  clearSelection();
  currentTurn = getOpponentColor(currentTurn);
  evaluateGameState(currentTurn);
  renderBoard();
}

function handleSquareClick(row, column) {
  if (gameOver) {
    return;
  }

  const clickedPiece = board[row][column];
  const move = getMoveByCoordinates(row, column);

  if (selectedSquare && move) {
    makeMove(selectedSquare, move);
    return;
  }

  if (clickedPiece && clickedPiece.color === currentTurn) {
    selectedSquare = { row, column };
    validMoves = getValidMoves(clickedPiece, board);
    statusMessage = validMoves.length
      ? `${formatColor(clickedPiece.color)} ${clickedPiece.type}: choose a highlighted square.`
      : `That ${clickedPiece.type} has no legal moves right now.`;
    renderBoard();
    return;
  }

  clearSelection();
  statusMessage = `Select a ${formatColor(currentTurn).toLowerCase()} piece.`;
  renderBoard();
}

function restartGame() {
  board = createInitialBoard();
  currentTurn = "white";
  selectedSquare = null;
  validMoves = [];
  lastMove = null;
  gameOver = false;
  statusMessage = "White to move.";
  capturedByWhite = [];
  capturedByBlack = [];
  renderBoard();
}

restartButton.addEventListener("click", restartGame);

initializeLabels();
restartGame();
