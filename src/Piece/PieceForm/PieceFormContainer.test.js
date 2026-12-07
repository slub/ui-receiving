import {
  QueryClient,
  QueryClientProvider,
} from 'react-query';

import {
  act,
  screen,
  waitFor,
  within,
} from '@folio/jest-config-stripes/testing-library/react';
import userEvent from '@folio/jest-config-stripes/testing-library/user-event';
import { dayjs } from '@folio/stripes/components';
import { useOkapiKy } from '@folio/stripes/core';
import {
  ORDER_FORMATS,
  ORDER_STATUSES,
  PIECE_STATUS,
  useAcqRestrictions,
  useClaimsSend,
  useCurrentUserTenants,
  useHoldingsAbandonmentAnalyzer,
  useLocationsQuery,
  useOrderLine,
  usePiecesStatusBatchUpdate,
} from '@folio/stripes-acq-components';

import { renderWithRouter } from 'helpers';
import { PIECE_FORM_FIELD_NAMES } from '../../common/constants';
import {
  useHoldingItems,
  useOrder,
  usePieceMutator,
  usePieces,
  useReceive,
  useTitle,
  useUnreceive,
} from '../../common/hooks';
import { usePieceQuickReceiving } from '../hooks';
import { PieceFormContainer } from './PieceFormContainer';

jest.mock('@folio/stripes/components', () => ({
  ...jest.requireActual('@folio/stripes/components'),
  Loading: jest.fn(() => 'Loading'),
}));
jest.mock('@folio/stripes-acq-components', () => ({
  ...jest.requireActual('@folio/stripes-acq-components'),
  FieldInventory: jest.fn().mockReturnValue('FieldInventory'),
  useAcqRestrictions: jest.fn(),
  useCentralOrderingContext: jest.fn(),
  useClaimsSend: jest.fn(),
  useCurrentUserTenants: jest.fn(),
  useHoldingsAbandonmentAnalyzer: jest.fn(),
  useLocationsQuery: jest.fn(),
  useOrderLine: jest.fn(),
  usePiecesStatusBatchUpdate: jest.fn(),
}));
jest.mock('../../common/components/LineLocationsView/LineLocationsView', () => jest.fn().mockReturnValue('LineLocationsView'));
jest.mock('../../common/hooks', () => ({
  ...jest.requireActual('../../common/hooks'),
  useHoldingItems: jest.fn(),
  useNumberGeneratorOptions: jest.fn(() => ({ data: [] })),
  useOrder: jest.fn(),
  usePieceMutator: jest.fn(),
  usePieces: jest.fn(),
  useReceive: jest.fn(),
  useTitle: jest.fn(),
  useUnreceive: jest.fn(),
}));
jest.mock('../../common/utils', () => ({
  ...jest.requireActual('../../common/utils'),
  getHoldingsItemsAndPieces: jest.fn(() => () => Promise.resolve({
    pieces: { totalRecords: 2 },
    items: { totalRecords: 1 },
  })),
  getItemById: jest.fn(() => () => Promise.resolve({})),
  getPieceById: jest.fn(() => () => Promise.resolve({ json: () => ({}) })),
}));
jest.mock('../hooks', () => ({
  ...jest.requireActual('../hooks'),
  usePieceQuickReceiving: jest.fn(),
  usePieceStatusChangeLog: jest.fn(() => ({ data: [] })),
}));

const today = dayjs();

const mutatePieceMock = jest.fn(() => Promise.resolve({ id: 'piece-id' }));
const unreceiveMock = jest.fn(() => Promise.resolve());
const onQuickReceiveMock = jest.fn(() => Promise.resolve());
const receiveMock = jest.fn(() => Promise.resolve());

const locations = [
  {
    id: 'location-id',
    code: 'LC',
  },
];

const order = {
  id: 'order-id',
  workflowStatus: ORDER_STATUSES.pending,
};

const orderLine = {
  id: 'order-line-id',
  purchaseOrderId: order.id,
  locations: locations.map(({ id }) => ({ locationId: id })),
  orderFormat: ORDER_FORMATS.physicalResource,
};

const title = {
  instanceId: 'instanceId',
  poLineId: orderLine.id,
};

const tenants = [{
  id: 'tenantId1',
  name: 'tenantName1',
  isPrimary: true,
},
{
  id: 'tenantId1',
  name: 'tenantName1',
  isPrimary: false,
}];

const restrictions = {};

const defaultProps = {
  initialValues: {
    id: 'piece-id',
    holdingId: 'holdingId',
    format: ORDER_FORMATS.physicalResource,
    [PIECE_FORM_FIELD_NAMES.sequenceNumber]: 42,
  },
  paneTitle: 'Piece form',
};

const latePieceInitialValues = {
  ...defaultProps.initialValues,
  receivingStatus: PIECE_STATUS.late,
};

const queryClient = new QueryClient();
const wrapper = ({ children }) => (
  <QueryClientProvider client={queryClient}>
    {children}
  </QueryClientProvider>
);

const renderPieceFormContainer = (props = {}) => renderWithRouter(
  <PieceFormContainer
    {...defaultProps}
    {...props}
  />,
  { wrapper },
);

describe('PieceFormContainer', () => {
  const sendClaims = jest.fn(() => Promise.resolve());
  const updatePiecesStatus = jest.fn(() => Promise.resolve());
  const analyzeHoldings = jest.fn(() => [{ abandoned: false }]);
  const analyzerFactory = jest.fn(() => ({ analyze: analyzeHoldings }));

  const kyMock = {
    get: jest.fn(() => ({ json: () => Promise.resolve({ configs: [] }) })),
  };

  beforeEach(() => {
    useAcqRestrictions.mockReturnValue({ restrictions });
    useClaimsSend.mockReturnValue({ sendClaims });
    useCurrentUserTenants.mockReturnValue(tenants);
    useHoldingsAbandonmentAnalyzer.mockReturnValue({ analyzerFactory });
    useHoldingItems.mockReturnValue({ itemsCount: 2 });
    useOkapiKy.mockReturnValue(kyMock);
    useOrder.mockReturnValue({ order });
    useOrderLine.mockReturnValue({ orderLine });
    useLocationsQuery.mockReturnValue({ locations });
    usePieceMutator.mockReturnValue({ mutatePiece: mutatePieceMock });
    usePieces.mockReturnValue({ piecesCount: 2 });
    usePiecesStatusBatchUpdate.mockReturnValue({ updatePiecesStatus });
    usePieceQuickReceiving.mockReturnValue({
      onCancelReceive: jest.fn(),
      onConfirmReceive: jest.fn(),
      onQuickReceive: onQuickReceiveMock,
    });
    useTitle.mockReturnValue({
      title,
      refetch: jest.fn(() => Promise.resolve(title)),
    });
    useReceive.mockReturnValue({ receive: receiveMock });
    useUnreceive.mockReturnValue({ unreceive: unreceiveMock });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should display the piece form', () => {
    renderPieceFormContainer();

    expect(screen.getByText(defaultProps.paneTitle)).toBeInTheDocument();
  });

  it('should handle save action', async () => {
    renderPieceFormContainer({
      initialValues: {
        ...defaultProps.initialValues,
        receivingStatus: PIECE_STATUS.expected,
      },
    });

    await userEvent.type(await screen.findByLabelText('ui-receiving.piece.displaySummary'), 'Test');
    await userEvent.click(await screen.findByTestId('dropdown-trigger-button'));
    await userEvent.click(await screen.findByText('stripes-components.saveAndClose'));

    expect(mutatePieceMock).toHaveBeenCalled();
  });

  it('should handle quick receive action', async () => {
    renderPieceFormContainer({
      initialValues: {
        ...defaultProps.initialValues,
        receivingStatus: PIECE_STATUS.expected,
      },
    });

    await userEvent.click(await screen.findByTestId('dropdown-trigger-button'));
    await userEvent.click(await screen.findByTestId('quickReceive'));

    expect(onQuickReceiveMock).toHaveBeenCalled();
  });

  it('should handle unreceive action', async () => {
    renderPieceFormContainer({
      initialValues: {
        ...defaultProps.initialValues,
        receivingStatus: PIECE_STATUS.received,
      },
    });

    await userEvent.click(await screen.findByTestId('dropdown-trigger-button'));
    await userEvent.click(await screen.findByTestId('unReceive-piece-button'));

    expect(unreceiveMock).toHaveBeenCalled();
  });

  it('should handle delete action', async () => {
    useOrder.mockReturnValue({
      order: {
        ...order,
        workflowStatus: ORDER_STATUSES.open,
      },
    });

    renderPieceFormContainer({
      initialValues: {
        ...defaultProps.initialValues,
        receivingStatus: PIECE_STATUS.expected,
      },
    });

    await act(async () => {
      await userEvent.click(await screen.findByTestId('dropdown-trigger-button'));
      await userEvent.click(await screen.findByTestId('delete-piece-button'));
    });

    await waitFor(() => expect(within(document.getElementById('delete-piece-confirmation-content')).queryByText('Loading')).not.toBeInTheDocument());

    await act(async () => {
      await userEvent.click(await screen.findByText('ui-receiving.piece.delete.confirm'));
    });

    expect(mutatePieceMock).toHaveBeenCalledWith(expect.objectContaining({
      options: expect.objectContaining({
        method: 'delete',
      }),
    }));
  });

  // TODO: rewrite for the modal with the claim preview, this test drives the previous dialog
  it.skip('should handle "Send claim" action with claiming integration', async () => {
    kyMock.get.mockReturnValueOnce({ json: () => Promise.resolve({ configs: [{ value: 'val' }] }) });

    renderPieceFormContainer({ initialValues: latePieceInitialValues });

    await userEvent.click(await screen.findByTestId('dropdown-trigger-button'));
    await userEvent.click(screen.getByTestId('send-claim-button'));

    expect(screen.getByText('ui-receiving.piece.sendClaim.withIntegration.message')).toBeInTheDocument();

    const claimExpiryInput1 = screen.getByRole('textbox', { name: /sendClaim.field.claimExpiryDate/ });

    await userEvent.type(claimExpiryInput1, today.add(3, 'days').format(claimExpiryInput1.placeholder));
    await userEvent.click(await screen.findByRole('button', { name: 'stripes-acq-components.FormFooter.save' }));

    expect(sendClaims).toHaveBeenCalledWith({
      data: {
        claimingInterval: 3,
        externalNote: undefined,
        internalNote: undefined,
        claimingPieceIds: ['piece-id'],
      },
    });
  });

  // TODO: rewrite for the modal with the claim preview, this test drives the previous dialog
  it.skip('should handle "Send claim" action without claiming integration', async () => {
    renderPieceFormContainer({ initialValues: latePieceInitialValues });

    await userEvent.click(await screen.findByTestId('dropdown-trigger-button'));
    await userEvent.click(screen.getByTestId('send-claim-button'));

    expect(screen.getByText('ui-receiving.piece.sendClaim.withoutIntegration.message')).toBeInTheDocument();

    const claimExpiryInput2 = screen.getByRole('textbox', { name: /sendClaim.field.claimExpiryDate/ });

    await userEvent.type(claimExpiryInput2, today.add(3, 'days').format(claimExpiryInput2.placeholder));
    await userEvent.click(await screen.findByRole('button', { name: 'stripes-acq-components.FormFooter.save' }));

    expect(updatePiecesStatus).toHaveBeenCalledWith({
      data: {
        claimingInterval: 3,
        pieceIds: ['piece-id'],
        receivingStatus: PIECE_STATUS.claimSent,
      },
    });
  });
});
