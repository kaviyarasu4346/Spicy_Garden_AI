import { Routes, Route } from 'react-router-dom';
import WelcomeScreen from './pages/kiosk/WelcomeScreen';
import OrderType from './pages/kiosk/OrderType';
import MenuBrowse from './pages/kiosk/MenuBrowse';
import ItemCustomize from './pages/kiosk/ItemCustomize';
import Cart from './pages/kiosk/Cart';
import Checkout from './pages/kiosk/Checkout';
import Payment from './pages/kiosk/Payment';
import OrderSuccess from './pages/kiosk/OrderSuccess';
import TrackOrder from './pages/kiosk/TrackOrder';
import ChatPanel from './components/chat/ChatPanel';
import AdminLogin from './pages/admin/Login';
import AdminDashboard from './pages/admin/Dashboard';
import AdminOrders from './pages/admin/Orders';
import AdminKitchen from './pages/admin/Kitchen';
import AdminMenu from './pages/admin/MenuManage';
import AdminCategories from './pages/admin/Categories';
import AdminPayments from './pages/admin/PaymentHistory';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<WelcomeScreen />} />
      <Route path="/order-type" element={<OrderType />} />
      <Route path="/menu" element={<MenuBrowse />} />
      <Route path="/menu/:itemId" element={<ItemCustomize />} />
      <Route path="/cart" element={<Cart />} />
      <Route path="/checkout" element={<Checkout />} />
      <Route path="/payment" element={<Payment />} />
      <Route path="/order-success" element={<OrderSuccess />} />
      <Route path="/track-order" element={<TrackOrder />} />
      <Route path="/track" element={<TrackOrder />} />
      <Route path="/chat" element={<ChatPanel />} />

      <Route path="/admin/login" element={<AdminLogin />} />
      <Route path="/admin/dashboard" element={<AdminDashboard />} />
      <Route path="/admin/orders" element={<AdminOrders />} />
      <Route path="/admin/kitchen" element={<AdminKitchen />} />
      <Route path="/admin/menu" element={<AdminMenu />} />
      <Route path="/admin/categories" element={<AdminCategories />} />
      <Route path="/admin/payments" element={<AdminPayments />} />
    </Routes>
  );
}
